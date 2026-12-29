/* This file is part of WebDefects. Tests of the engine against exact and published results.

     engine_tests [--loud] [group ...] */

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <functional>

#include "field.hpp"
#include "lattice.hpp"

using namespace webdefects;

namespace
{
  int passed = 0, failed = 0;
  bool loud = false;
  void ok(bool good, const std::string& what)
  {
    if (good) passed++;
    else
    {
      failed++;
      std::printf("  FAILED %s\n", what.c_str());
    }
  }
  std::string text(double x) { char s[40];  std::snprintf(s, sizeof s, "%.7g", x);  return s; }
  void near(double a, double b, double within, const std::string& what)
  {
    if (loud) std::printf("    %-84s %14.7g  expected %14.7g  allowed %.2g\n", what.c_str(), a, b, within);
    ok(std::fabs(a - b) <= within, what + ": " + text(a) + " instead of " + text(b));
  }
  template <typename F> std::string refused(F f) { try { f(); } catch (const std::invalid_argument& e) { return e.what(); }  return ""; }

  struct Named { std::string name;  int euler;  std::function<Mesh(int)> make; };
  const std::vector<Named>& surfaces()
  {
    static const std::vector<Named> all = {
      {"box", 0, [](int n) { return Mesh::box(n); }}, {"disc", 1, [](int n) { return Mesh::disc(n); }}, {"ring", 0, [](int n) { return Mesh::ring(n, 0.4); }},
      {"sphere", 2, [](int n) { return Mesh::sphere(n); }}, {"long ellipsoid", 2, [](int n) { return Mesh::ellipsoid(n, 3); }}, {"flat ellipsoid", 2, [](int n) { return Mesh::ellipsoid(n, 0.4); }},
      {"torus", 0, [](int n) { return Mesh::torus(n, 1.5); }}, {"bump", 1, [](int n) { return Mesh::bump(n, 1.5); }}, {"cone", 1, [](int n) { return Mesh::cone(n, 1.0 / 3); }}, {"pretzel", -2, [](int n) { return Mesh::pretzel(n); }}};
    return all;
  }
  int total(const Model& m) { int sum = 0;  for (const Spot& s : m.spots(0)) sum += s.charge;  return sum; }
  /** Nearest place on the surface. With z = 99 it is the place that one sees from above at x and y. */
  Vec on(const Mesh& m, const Vec& at)
  {
    if (at.z != 99) return m.at[nearest_vertex(m, at)];
    double least = 1e300;
    Vec best;
    for (int v = 0; v < m.size(); v++) { const double r = std::hypot(m.at[v].x - at.x, m.at[v].y - at.y);  if (m.normal[v].z > 0 && r < least) { least = r;  best = m.at[v]; } }
    return best;
  }

  // ------------------------------------------------------------------------------------------------------------------- surfaces

  /** Every side has two triangles, areas are right, and the curvature adds up. */
  void meshes()
  {
    for (const auto& s : surfaces()) for (int n : {32, 64})
    {
      const Mesh m = s.make(n);
      const std::string what = s.name + " " + std::to_string(n);
      int walls = 0, loose = 0;
      for (const Edge& e : m.edges) { if (e.left < 0) loose++;  if (e.right < 0) walls++; }
      ok(loose == 0, what + ": each side has a triangle at its left");
      const int v = m.size(), e = static_cast<int>(m.edges.size()), f = static_cast<int>(m.triangles.size());
      ok(v - e + f == s.euler && m.euler == s.euler, what + ": Euler characteristic " + std::to_string(v - e + f));
      double bend = 0, gauss = 0, least = 1, shortest = 9, longest = 0;
      for (double c : m.curvature) bend += c;
      for (int i = 0; i < v; i++) if (!m.wall[i]) gauss += m.gauss[i] * m.area[i];
      for (const Edge& x : m.edges) { least = std::min(least, x.weight);  const double l = norm(m.way(m.at[x.a], m.at[x.b]));  shortest = std::min(shortest, l);  longest = std::max(longest, l); }
      if (walls == 0) near(bend / (2 * PI), s.euler, 1e-9, what + ": all curvature together / 2 pi");
      if (walls == 0) near(gauss / (2 * PI), s.euler, 1e-9, what + ": curvature of the vertices / 2 pi");
      if (m.flat) near(bend, 0, 1e-9, what + ": it is flat");
      ok(std::abs(v / (static_cast<double>(n) * n) - 1) < (s.name == "box" ? 0.26 : 0.12), what + ": number of points " + std::to_string(v));
      ok(least > -0.12, what + ": smallest weight " + text(least));
      ok(shortest > 0.45 && longest < 1.6, what + ": distances between neighbours from " + text(shortest) + " to " + text(longest));
      // The way there and the way back
      double wrong = 0;
      for (int t = 0; t < f; t++) wrong = std::max(wrong, std::abs(dot(m.normal[m.triangles[t][0]], unit(cross(m.way(m.at[m.triangles[t][0]], m.at[m.triangles[t][1]]), m.way(m.at[m.triangles[t][0]], m.at[m.triangles[t][2]])))) < 0 ? 1.0 : 0.0));
      ok(wrong == 0, what + ": all normals point to the same side as the triangles");
    }
    const Mesh s = Mesh::sphere(64);
    double area = 0, worst = 0;
    const auto curvature = s.smooth_curvature();
    for (int i = 0; i < s.size(); i++) { area += s.area[i];  worst = std::max(worst, std::abs(curvature[i] * s.extent * s.extent - 1)); }
    near(area / (4 * PI * s.extent * s.extent), 1, 0.003, "area of the sphere");
    ok(worst < 0.03, "the curvature of the sphere is the same everywhere, within " + text(worst));
    for (double missing : {0.1, 1.0 / 6, 0.5})
    {
      const Mesh c = Mesh::cone(64, missing);
      double tip = 0;
      for (double k : c.curvature) tip += k;
      near(tip / (2 * PI), missing, 0.002, "curvature at the tip of the cone / 2 pi");
    }
  }

  /** The total charge is p times the Euler characteristic, at all times, for all symmetries. */
  void charges()
  {
    for (const auto& s : surfaces())
    {
      const Mesh m = s.make(32);
      bool closed = true;
      for (const Edge& e : m.edges) if (e.right < 0) closed = false;
      for (int p : {1, 2, 3, 4, 6})
      {
        Field f(m, p, 5);
        const bool walls = !closed;
        if (walls) f.walls(Hold::along, Hold::along);
        f.random();
        bool good = true;
        for (int i = 0; i < 40; i++) { if (total(f) != p * s.euler) good = false;  f.run(i < 20 ? 3 : 60); }
        ok(good, s.name + ", p = " + std::to_string(p) + ": the total charge is always p times the Euler characteristic" + (walls ? " (directions along the walls)" : ""));
      }
    }
  }

  // ----------------------------------------------------------------------------------------------------------------- the field model

  /** The motion is minus the slope of the energy, and the energy never grows. */
  void slope()
  {
    for (const auto& s : surfaces()) for (int p : {1, 2, 6}) for (double contrast : {0.0, 0.7, -0.7})
    {
      if (p > 2 && contrast != 0) continue;
      Field f(s.make(32), p, 3);
      f.contrast(contrast);
      f.random();
      f.run(30);
      const auto a = f.state();
      f.run(1);
      const auto b = f.state();
      const int n = f.mesh().size();
      double wanted = 0;
      for (int v = 0; v < n; v++) wanted -= f.mesh().area[v] * (std::pow(b[v] - a[v], 2) + std::pow(b[n + v] - a[n + v], 2)) / std::pow(f.step_length(), 2);
      double e[2];
      for (int k = 0; k < 2; k++)
      {
        auto c = a;
        for (std::size_t i = 0; i < c.size(); i++) c[i] += (k ? 1e-4 : -1e-4) * (b[i] - a[i]) / f.step_length();
        f.state(c);
        e[k] = f.energy().all() * p * p;
      }
      const std::string what = s.name + ", p = " + std::to_string(p) + ", contrast " + text(contrast);
      near((e[1] - e[0]) / 2e-4 / wanted, 1, 1e-6, what + ": slope of the energy along the motion");
      f.state(b);
      double last = f.energy().all();
      int up = 0;
      for (int i = 0; i < 1500; i++) { f.run(1);  const double now = f.energy().all();  if (now > last + 1e-12 * std::abs(last)) up++;  last = now; }
      ok(up == 0, what + ": the energy grew in " + std::to_string(up) + " steps");
    }
  }

  double theta1(double x, double ratio)
  {
    double sum = 0;
    for (int n = 0; n < 8; n++) sum += (n & 1 ? -2 : 2) * std::exp(-PI * ratio * (n + 0.5) * (n + 0.5)) * std::sin((2 * n + 1) * x);
    return sum;
  }

  /** The energy of a pair in a periodic box, against the exact result with theta functions. It is 2 pi s^2 ln r for small distances. */
  void pair()
  {
    for (int p : {1, 2, 4, 6})
    {
      double first = 0, start = 0;
      for (double r : {8, 16, 24, 40})
      {
        Field f(Mesh::box(128), p, 1);
        f.aligned(0.3);
        const Mesh& m = f.mesh();
        f.insert({40, 0.5 * m.height, 0}, {40 + r, 0.5 * m.height, 0});
        const auto spots = f.spots(0);
        ok(spots.size() == 2, "there are two defects");
        // Before anything moved, a defect is in the middle of its triangle
        const double d = norm(m.way(centre(m, spots[0].triangle), centre(m, spots[1].triangle)));
        const auto phase = f.phase();
        double e = 0;
        for (const Edge& edge : m.edges) e += 0.5 * edge.weight * std::pow(turn_along(edge, phase, p), 2) / (p * p);
        const double exact = 2 * PI / (p * p) * (std::log(theta1(PI * d / m.length, m.height / m.length)) + PI * d * d / (m.length * m.height));
        if (r == 8) { first = e;  start = exact; }
        else near((e - first) / (exact - start), 1, 1e-4, "p = " + std::to_string(p) + ": energy to pull a pair from 8 to " + text(d));
      }
    }
  }

  /** Four defects of charge 1/p in a disc with directions across the wall: they stop where the theory puts them. */
  void rings()
  {
    for (int p : {2, 3, 4, 6})
    {
      Field f(Mesh::disc(64), p, 1);
      f.walls(Hold::across, Hold::free);
      f.one(p, 0);
      f.shake(0.01);
      f.run(9000);
      const auto spots = f.spots(0);
      ok(static_cast<int>(spots.size()) == p, "p = " + std::to_string(p) + ": the defect splits into " + std::to_string(spots.size()));
      double mean = 0;
      for (const Spot& s : spots) mean += norm(s.at) / static_cast<double>(spots.size());
      near(mean / f.mesh().extent, std::pow((p - 1.0) / (3 * p - 1), 0.5 / p), 0.012, "p = " + std::to_string(p) + ": radius of the ring of defects / radius of the disc");
    }
  }

  /** With unequal costs, a frame that is turned together with all directions changes nothing, and the energies of an aster and a vortex
      are those of splay and of bend. */
  void contrast()
  {
    for (int p : {1, 2})
    {
      Field f(Mesh::disc(48), p, 4);
      f.contrast(0.6);
      const int n = f.mesh().size();
      // A smooth field, and the same field turned by 60 degrees: the disc has this symmetry only on average, so compare a formula instead
      std::vector<double> a(2 * n);
      double e[2];
      for (int k = 0; k < 2; k++)
      {
        const double turn = k * PI / 5;
        for (int v = 0; v < n; v++)
        {
          const Vec r = f.mesh().at[v];
          const double x = std::cos(turn) * r.x + std::sin(turn) * r.y, y = std::cos(turn) * r.y - std::sin(turn) * r.x;
          const double angle = 0.8 * std::sin(0.12 * x) + 0.5 * std::cos(0.09 * y + 0.05 * x) + turn, s = std::exp(-0.002 * (x * x + y * y));
          a[v] = s * std::cos(p * angle);
          a[n + v] = s * std::sin(p * angle);
        }
        f.state(a);
        e[k] = f.energy().contrast;
      }
      near(e[1] / e[0], 1, 0.004, "p = " + std::to_string(p) + ": contrast energy of a turned field");
    }
    for (double contrast : {0.6, -0.6}) for (double turn : {0.0, PI / 2})
    {
      double e[2];
      int k = 0;
      double r[2];
      for (int n : {48, 96})
      {
        Field f(Mesh::disc(n), 1, 1);
        f.contrast(contrast);
        f.one(1, turn);
        f.run(400);
        e[k] = f.energy().all();
        r[k++] = f.mesh().extent;
      }
      const double cost = turn == 0 ? 1 - contrast : 1 + contrast;
      near((e[1] - e[0]) / (PI * std::log(r[1] / r[0])), cost, 0.03, std::string(turn == 0 ? "aster" : "vortex") + ", contrast " + text(contrast) + ": energy / pi ln R");
    }
    for (double contrast : {0.6, -0.6, 0.0})
    {
      Field f(Mesh::disc(40), 1, 1);
      f.contrast(contrast);
      f.one(1, PI / 4);
      while (f.time() < 400) f.run(10);
      const auto phase = f.phase();
      double c = 0, s = 0;
      for (int v = 0; v < f.mesh().size(); v++) { const Vec& at = f.mesh().at[v];  const double d = norm(at) / f.mesh().extent;  if (d > 0.3 && d < 0.6) { const double a = phase[v] - std::atan2(at.y, at.x);  c += std::cos(a);  s += std::sin(a); } }
      near(std::atan2(s, c) * 180 / PI, contrast > 0 ? 0 : contrast < 0 ? 90 : 45, 7, "a spiral becomes an aster, a vortex or stays, contrast " + text(contrast));
    }
  }

  // -------------------------------------------------------------------------------------------------------------------- by hand

  /** Defects that are put in are where they should be, with the right charge, on every surface. */
  void hands()
  {
    for (const auto& s : surfaces()) for (int p : {1, 2, 6})
    {
      const Mesh m = s.make(48);
      const std::string what = s.name + ", p = " + std::to_string(p);
      Field f(m, p, 2);
      f.random();
      f.run(3000);
      const int before = total(f), many = static_cast<int>(f.spots(0).size());
      const double r = m.extent;
      const bool flat = m.length > 0;
      // Two places far from each other and from the walls
      const Vec a = on(m, flat ? Vec{0.3 * m.length, 0.4 * m.height, 0} : s.name == "torus" ? Vec{99, 10, 0} : Vec{0.6 * r, 0.1 * r, 99}), b = on(m, flat ? Vec{0.6 * m.length, 0.5 * m.height, 0} : s.name == "torus" ? Vec{99, -10, 0} : Vec{-0.5 * r, 0.3 * r, 99});
      f.insert(a, b);
      ok(total(f) == before, what + ": a pair does not change the total charge");
      int plus = 0, minus = 0;
      for (const Spot& x : f.spots(0)) { if (x.charge > 0 && norm(m.way(x.at, a)) < 1.5) plus += x.charge;  if (x.charge < 0 && norm(m.way(x.at, b)) < 1.5) minus -= x.charge; }
      ok(plus >= 1 && minus >= 1, what + ": both defects are at their places");
      ok(static_cast<int>(f.spots(0).size()) >= many, what + ": the others are still there");
      if (s.euler == 1 || s.name == "ring") { f.insert_single(on(m, {0.35 * r, -0.4 * r, 99}));  ok(total(f) == before + 1, what + ": a single defect goes in"); }
      else ok(!refused([&] { f.insert_single(a); }).empty(), what + ": a single defect is not possible");
    }
    Field f(Mesh::box(48), 2, 1);
    f.aligned(0);
    f.insert({10, 20, 0}, {30, 20, 0});
    f.shift({30, 20, 0}, {30, 35, 0});
    auto q = f.spots(0);
    ok(q.size() == 2, "after a move there are still two");
    for (const Spot& s : q) if (s.charge < 0) near(norm(f.mesh().way(s.at, {30, 35, 0})), 0, 1, "distance of the moved defect from its new place");
    ok(!refused([&] { f.shift({20, 5, 0}, {5, 5, 0}); }).empty(), "nothing to move");
    f.shift({30, 35, 0}, {10.4, 20, 0});
    f.run(200);
    ok(f.spots(0).empty(), "a defect that is moved onto its partner disappears");
    f.comb({20, 20, 0}, {0, 1, 0}, 8);
    f.comb({20, 20, 0}, {0, 1, 0}, 8);
    near(f.values("angle")[nearest_vertex(f.mesh(), {20, 20, 0})], PI, 0.4, "p times the angle after the comb");
    f.stir({20, 20, 0}, 6);
    ok(total(f) == 0 && !f.spots(0).empty(), "stirring makes defects in pairs");
    Lattice l(64, false, 1);
    l.aligned(0);
    l.insert({20, 20, 0}, {40, 30, 0}, 1);
    ok(l.spots().size() == 2 && total(l) == 0, "a pair on the lattice");
    l.shift({40, 30, 0}, {50, 50, 0});
    q = l.spots();
    ok(q.size() == 2, "a move on the lattice");
    for (const Spot& s : q) if (s.charge < 0) near(norm(l.mesh().way(s.at, {50, 50, 0})), 0, 1, "distance from its new place, on the lattice");
    Lattice h(64, true, 1);
    h.mix(0.3);
    h.aligned(0);
    h.insert({20, 20, 0}, {40, 20, 0}, 1);
    ok(h.spots().size() == 2, "two half vortices");
    ok(h.strings().size() / 4 >= 19 && h.strings().size() / 4 <= 23, "a line of " + std::to_string(h.strings().size() / 4) + " bonds between them");
  }

  /** The turn along a loop and the curvature inside give the charge inside, which is also the sum of the triangles. */
  void loops()
  {
    for (const auto& s : surfaces())
    {
      const Mesh m = s.make(48);
      for (int p : {1, 2, 4})
      {
        Field f(m, p, 7);
        f.random();
        f.run(60);
        Random random(3);
        int closed = 0;
        for (int i = 0; i < 12; i++)
        {
          std::vector<int> through;
          const int middle = static_cast<int>(random.uniform() * m.size()) % m.size();
          const double r = 3 + 8 * random.uniform();
          for (int k = 0; k < 14; k++) through.push_back(nearest_vertex(m, m.at[middle] + m.direction(middle, 2 * PI * k / 14) * r));
          Loop l;
          if (!refused([&] { l = f.loop(through); }).empty() || !l.closed) continue;
          closed++;
          if (!l.hole) near(l.turning + l.bending, l.inside, 1e-7, s.name + ": turn along the loop and curvature inside");
          ok(l.plus - l.minus == l.inside, s.name + ": positive and negative charges inside");
        }
        ok(closed >= 8, s.name + ": " + std::to_string(closed) + " of 12 loops were closed");
      }
    }
    // Around the torus there is no inside. Around the hole of a ring there is, and it has a wall.
    Field t(Mesh::torus(48, 2.5), 2, 1);
    t.aligned(0);
    std::vector<int> through;
    for (int k = 0; k < 40; k++) through.push_back(nearest_vertex(t.mesh(), {99 * std::cos(2 * PI * k / 40), 99 * std::sin(2 * PI * k / 40), 0}));
    ok(!t.loop(through).closed, "a loop around the torus has no inside");
    Field r(Mesh::ring(48, 0.4), 1, 1);
    r.one(1, 0.5);
    through.clear();
    for (int k = 0; k < 40; k++) through.push_back(nearest_vertex(r.mesh(), {0.7 * r.mesh().extent * std::cos(2 * PI * k / 40), 0.7 * r.mesh().extent * std::sin(2 * PI * k / 40), 0}));
    const Loop l = r.loop(through);
    ok(l.closed && l.hole, "a loop around the hole of a ring");
    near(l.turning, 1, 1e-9, "turn around the hole");
    Field d(Mesh::disc(48), 2, 1);
    d.one(2, 0);
    ok(refused([&] { d.loop({5, 5, 5}); }).find("small") != std::string::npos, "a loop that is a point");
    // A figure of eight: the smaller half is cut off
    Lattice h(64, true, 1);
    h.mix(0.3);
    h.aligned(0);
    h.insert({20, 20, 0}, {40, 20, 0}, 1);
    through.clear();
    for (int k = 0; k < 20; k++) through.push_back(nearest_vertex(h.mesh(), {20 + 6 * std::cos(2 * PI * k / 20), 20 + 6 * std::sin(2 * PI * k / 20), 0}));
    ok(h.loop(through).inside == 1, "one half inside a loop on the lattice");
  }

  // --------------------------------------------------------------------------------------------------------------- the lattice

  struct Mean { double value, error; };
  Mean mean(const std::vector<double>& x)
  {
    double s = 0, s2 = 0;
    for (double y : x) { s += y;  s2 += y * y; }
    const double n = static_cast<double>(x.size());
    return {s / n, std::sqrt(std::max(0.0, s2 / n - s * s / n / n) / (n - 1))};
  }

  /** The stiffness at 1/T = 1.1199, against Table 1 of M. Hasenbusch, J. Phys. A 38, 5869 (2005) */
  void stiffness()
  {
    const double t = 1 / 1.1199;
    for (const auto& [n, published] : {std::pair<int, double>{16, 0.72536}, {32, 0.70883}})
    {
      Lattice l(n, false, 11);
      l.temperature(t);
      l.aligned(0);
      l.measure(500);
      std::vector<double> x;
      for (int i = 0; i < 30; i++) x.push_back(Lattice::stiffness(l.measure(n == 16 ? 2500 : 900), n, t) / t);
      const Mean m = mean(x);
      near(m.value, published, 3.5 * m.error, "stiffness / T of the XY model, L = " + std::to_string(n));
      ok(m.error < 0.0025, "its error is " + text(m.error));
    }
    // cos 2 phi alone: the same model for 2 phi, and four times the stiffness
    Lattice l(16, true, 12);
    l.mix(0);
    l.temperature(t);
    l.aligned(0);
    l.measure(500);
    std::vector<double> x;
    for (int i = 0; i < 30; i++) x.push_back(Lattice::stiffness(l.measure(2500), 16, t) / t / 4);
    const Mean m = mean(x);
    near(m.value, 0.72536, 3.5 * m.error, "stiffness / 4 T of the model with cos 2 phi");
  }

  /** A second program that works with the angle itself, and has no trick at all: -J cos(p (theta_a - theta_b)) for every p */
  Mean plain(int n, double t, const std::function<double(double)>& bond, double width, unsigned seed, int sweeps)
  {
    Random random(seed);
    std::vector<double> a(n * n, 0), means;
    for (int s = 0; s < sweeps + 500; s++)
    {
      for (int i = 0; i < n * n; i++)
      {
        const int v = static_cast<int>(random.uniform() * n * n) % (n * n), x = v % n, y = v / n;
        const double to = a[v] + width * (2 * random.uniform() - 1);
        double change = 0;
        for (int o : {y * n + (x + 1) % n, y * n + (x + n - 1) % n, ((y + 1) % n) * n + x, ((y + n - 1) % n) * n + x}) change += bond(to - a[o]) - bond(a[v] - a[o]);
        if (change <= 0 || random.uniform() < std::exp(-change / t)) a[v] = to;
      }
      if (s < 500) continue;
      double e = 0;
      for (int v = 0; v < n * n; v++) e += bond(a[v] - a[(v / n) * n + (v + 1) % n]) + bond(a[v] - a[(v + n) % (n * n)]);
      if ((s - 500) % 200 == 0) means.push_back(0);
      means.back() += e / (n * n) / 200;
    }
    return mean(means);
  }

  void symmetries()
  {
    const double t = 0.9;
    const int n = 10;
    Lattice l(n, false, 3);
    l.temperature(t);
    l.aligned(0);
    l.run(500);
    std::vector<double> x;
    for (int i = 0; i < 100; i++) { double e = 0;  for (int k = 0; k < 400; k++) { l.run(1);  e += l.energy() / (n * n) - 2; }  x.push_back(e / 400); }
    const Mean ours = mean(x);
    x.clear();
    for (int i = 0; i < 40; i++) x.push_back(l.measure(400).energy);
    const Mean clusters = mean(x);
    near(clusters.value, ours.value, 3.5 * std::hypot(clusters.error, ours.error), "energy with clusters and without");
    for (int p : {1, 2, 4, 6})
    {
      const Mean m = plain(n, t, [&](double d) { return -std::cos(p * d); }, 1.5 / p, 20 + p, 12000);
      near(m.value, ours.value, 3.5 * std::hypot(m.error, ours.error), "energy per site with cos(" + std::to_string(p) + " theta), another program");
    }
  }

  /** Not at temperatures in between: there, turns that go around the whole box stay for thousands of sweeps if only single sites move. */
  void mixtures()
  {
    for (const auto& [part, t] : {std::pair<double, double>{0.3, 0.2}, {0.3, 1.0}, {0.2, 0.9}, {0.7, 1.2}})
    {
      const int n = 10;
      const double mix = part;
      Lattice l(n, true, 3);
      l.mix(mix);
      l.temperature(t);
      l.aligned(0);
      l.run(500);
      std::vector<double> x;
      for (int i = 0; i < 160; i++) { double e = 0;  for (int k = 0; k < 600; k++) { l.run(1);  e += l.energy() / (n * n) - 2; }  x.push_back(e / 600); }
      const Mean ours = mean(x);
      x.clear();
      for (int i = 0; i < 160; i++) x.push_back(l.measure(300).energy);
      const Mean clusters = mean(x);
      const std::string what = "part " + text(mix) + ", T = " + text(t) + ": ";
      near(clusters.value, ours.value, 3.5 * std::hypot(clusters.error, ours.error), what + "energy with clusters and without");
      const Mean m = plain(n, t, [&](double d) { return -mix * std::cos(d) - (1 - mix) * std::cos(2 * d); }, 1.2, 31, 48000);
      near(m.value, ours.value, 3.5 * std::hypot(m.error, ours.error), what + "energy per site, another program");
    }
  }

  /** Without temperature the energy never grows, and a pair on the lattice is caught if it is far apart. */
  void cold()
  {
    for (double mix : {1.0, 0.3, 0.0})
    {
      Lattice l(32, mix < 1, 5);
      if (mix < 1) l.mix(mix);
      l.random();
      double last = l.energy();
      int up = 0;
      for (int i = 0; i < 400; i++) { l.run(1);  const double e = l.energy();  if (e > last + 1e-4) up++;  last = e; }
      ok(up == 0, "part " + text(mix) + ": the energy grew in " + std::to_string(up) + " sweeps at T = 0");
      ok(total(l) == 0, "the total charge is zero");
    }
    for (int d : {8, 10, 12, 16, 20})
    {
      Lattice l(64, false, 3);
      l.aligned(0);
      l.insert({32.05 - d / 2, 32.05, 0}, {32.05 + d - d / 2, 32.05, 0});
      l.run(20000);
      ok(l.spots().empty() == (d < 11), "T = 0: a pair at distance " + std::to_string(d) + (l.spots().empty() ? " disappears" : " stays"));
    }
  }

  /** Charges without arctangents are the same as with them. */
  void counting()
  {
    for (bool mixed : {false, true})
    {
      Lattice l(48, mixed, 8);
      l.random();
      const auto spots = l.spots();
      std::vector<int> found(48 * 48, 0), other(48 * 48, 0);
      for (const Spot& s : spots) found[s.triangle / 2] = s.charge;
      auto phase = l.phase();
      if (mixed) for (double& a : phase) a *= 2;
      for (int v = 0; v < 48 * 48; v++)
      {
        const int x = v % 48, y = v / 48, at[4] = {v, y * 48 + (x + 1) % 48, ((y + 1) % 48) * 48 + (x + 1) % 48, ((y + 1) % 48) * 48 + x};
        double sum = 0;
        for (int k = 0; k < 4; k++) sum += wrap(phase[at[(k + 1) & 3]] - phase[at[k]]);
        other[v] = static_cast<int>(std::lround(sum / (2 * PI)));
      }
      ok(found == other && !spots.empty(), std::to_string(spots.size()) + " charges on the lattice");
      if (!mixed) continue;
      // Each line ends at a half: around a square with an odd number of crossed bonds there is an odd charge.
      std::vector<int> crossed(48 * 48, 0);
      const auto lines = l.strings();
      for (std::size_t i = 0; i < lines.size(); i += 4)
      {
        const int x = static_cast<int>(lines[i]) % 48, y = static_cast<int>(lines[i + 1]) % 48;
        const bool upright = lines[i] == lines[i + 2];
        // A piece of a line goes from the middle of one square to the middle of another one.
        crossed[((y + 47) % 48) * 48 + (x + 47) % 48]++;
        crossed[upright ? y * 48 + (x + 47) % 48 : ((y + 47) % 48) * 48 + x]++;
      }
      bool good = true;
      for (int v = 0; v < 48 * 48; v++) if ((crossed[v] & 1) != (std::abs(found[v]) & 1)) good = false;
      ok(good, "lines end at half charges and nowhere else");
    }
  }

  void repeating()
  {
    Field a(Mesh::sphere(32), 2, 9), b(Mesh::sphere(32), 2, 9), c(Mesh::sphere(32), 2, 10);
    for (Field* f : {&a, &b, &c}) { f->random();  f->run(100); }
    ok(a.state() == b.state() && a.state() != c.state(), "the same seed gives the same run");
    const auto kept = a.state();
    const double time = a.time();
    a.run(50);
    b.state(kept);
    b.clock(time, 100);
    b.run(50);
    ok(a.state() == b.state() && a.time() == b.time(), "it goes on from a saved state");
    Lattice l(32, false, 4), m(32, false, 4);
    for (Lattice* x : {&l, &m}) { x->temperature(0.8);  x->random();  x->run(50); }
    ok(l.state() == m.state(), "the same seed gives the same run on the lattice");
  }

  void refusals()
  {
    ok(!refused([] { Mesh::box(50); }).empty(), "a box with 50 columns");
    ok(!refused([] { Mesh::square(33); }).empty(), "an odd lattice");
    ok(!refused([] { Field f(Mesh::disc(24), 5, 1); }).empty(), "p = 5");
    Field f(Mesh::disc(24), 4, 1);
    ok(!refused([&] { f.contrast(0.5); }).empty(), "contrast for p = 4");
    ok(!refused([&] { f.core(0); }).empty(), "no core");
    ok(!refused([&] { f.state({1, 2, 3}); }).empty(), "a state of another size");
    ok(!refused([&] { f.state(std::vector<double>(2 * f.mesh().size(), std::nan(""))); }).empty(), "a state without numbers");
    ok(!refused([&] { f.values("smell"); }).empty(), "a picture that does not exist");
    ok(!refused([&] { f.insert({0, 0, 0}, {0, 0, 0}); }).empty(), "a pair at one place");
    f.walls(Hold::along, Hold::free);
    ok(!refused([&] { f.insert_single({0, 0, 0}); }).empty(), "a single defect with directions held at the wall");
    Field s(Mesh::sphere(24), 1, 1);
    ok(!refused([&] { s.one(1, 0); }).empty(), "one defect in the middle of a sphere");
    Lattice l(16, false, 1);
    ok(!refused([&] { l.temperature(-1); }).empty(), "a negative temperature");
    ok(!refused([&] { l.mix(0.5); }).empty(), "two terms on a lattice with one");
    ok(!refused([&] { l.insert_single({3, 3, 0}, 1); }).empty(), "a single defect in a periodic box");
    ok(!refused([&] { l.state(std::vector<double>(512, 0.5)); }).empty(), "directions of the wrong length");
  }
}

int main(int argc, char** argv)
{
  const std::vector<std::pair<std::string, void (*)()>> groups = {{"meshes", meshes}, {"charges", charges}, {"slope", slope}, {"pair", pair}, {"rings", rings}, {"contrast", contrast}, {"hands", hands}, {"loops", loops},
    {"stiffness", stiffness}, {"symmetries", symmetries}, {"mixtures", mixtures}, {"cold", cold}, {"counting", counting}, {"repeating", repeating}, {"refusals", refusals}};
  std::vector<std::string> wanted;
  for (int i = 1; i < argc; i++) if (std::string(argv[i]) == "--loud") loud = true; else wanted.push_back(argv[i]);
  for (const auto& [name, run] : groups)
  {
    if (!wanted.empty() && std::find(wanted.begin(), wanted.end(), name) == wanted.end()) continue;
    const int before = failed;
    const auto start = std::chrono::steady_clock::now();
    try { run(); } catch (const std::exception& e) { ok(false, name + ": " + e.what()); }
    std::printf("%s %s (%.1f s)\n", failed == before ? "ok     " : "FAILED ", name.c_str(), std::chrono::duration<double>(std::chrono::steady_clock::now() - start).count());
  }
  std::printf("%d checks passed, %d failed\n", passed, failed);
  return failed ? 1 : 0;
}
