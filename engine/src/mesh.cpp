/* This file is part of WebDefects. */

#include "mesh.hpp"

#include <algorithm>
#include <cstdint>
#include <map>
#include <numeric>
#include <unordered_map>

namespace webdefects
{
  namespace
  {
    const double TALL = std::sqrt(3.0) / 2;                  // height of a triangle with equal sides
    using Pair = std::uint64_t;
    Pair pair(int a, int b) { return (static_cast<Pair>(static_cast<std::uint32_t>(a)) << 32) | static_cast<std::uint32_t>(b); }

    /** The angle at a corner between two sides, from the lengths of all three. c is the opposite one. */
    double corner(double a, double b, double c) { return std::acos(std::clamp((a * a + b * b - c * c) / (2 * a * b), -1.0, 1.0)); }

    /** A surface with two holes: the points at which this is zero */
    constexpr double THICK = 0.012;
    double pretzel_value(const Vec& p) { const double u = p.x * (p.x - 1) * (p.x - 1) * (p.x - 2) + p.y * p.y;  return u * u + p.z * p.z - THICK; }
    Vec pretzel_slope(const Vec& p)
    {
      const double x = p.x, u = x * (x - 1) * (x - 1) * (x - 2) + p.y * p.y, dx = (x - 1) * (x - 1) * (2 * x - 2) + 2 * x * (x - 1) * (x - 2);
      return {2 * u * dx, 4 * u * p.y, 2 * p.z};
    }
  }

  // ------------------------------------------------------------------------------------------------- what follows from triangles

  double Mesh::total_area() const
  {
    double sum = 0;
    for (const auto& t : triangles) sum += 0.5 * norm(cross(way(at[t[0]], at[t[1]]), way(at[t[0]], at[t[2]])));
    return sum;
  }

  void Mesh::improve()
  {
    std::unordered_map<Pair, int> across;                    // the triangle that has the side from a to b
    across.reserve(4 * triangles.size());
    for (int t = 0; t < static_cast<int>(triangles.size()); t++) for (int k = 0; k < 3; k++) across[pair(triangles[t][k], triangles[t][(k + 1) % 3])] = t;
    std::vector<int> valence(at.size(), 0);
    for (const auto& t : triangles) for (int v : t) valence[v]++;
    const auto third = [&](int t, int a, int b) { for (int v : triangles[t]) if (v != a && v != b) return v;  return -1; };
    const auto far = [&](int a, int b) { return norm(way(at[a], at[b])); };
    for (int round = 0; round < 40; round++)
    {
      int turned = 0;
      for (std::size_t t = 0; t < triangles.size(); t++) for (int k = 0; k < 3; k++)
      {
        const int a = triangles[t][k], b = triangles[t][(k + 1) % 3];
        const auto beyond = across.find(pair(b, a));
        if (beyond == across.end()) continue;
        const int s = beyond->second, c = third(static_cast<int>(t), a, b), d = third(s, a, b);
        if (c == d || valence[a] < 5 || valence[b] < 5 || across.count(pair(c, d)) || across.count(pair(d, c))) continue;
        const double ab = far(a, b), angles = corner(far(c, a), far(c, b), ab) + corner(far(d, a), far(d, b), ab);
        if (angles < PI + 1e-6) continue;
        across.erase(pair(a, b));
        across.erase(pair(b, a));
        triangles[t] = {c, a, d};                            // c-a-d and d-b-c instead of a-b-c and b-a-d
        triangles[s] = {d, b, c};
        for (int tt : {static_cast<int>(t), s}) for (int i = 0; i < 3; i++) across[pair(triangles[tt][i], triangles[tt][(i + 1) % 3])] = tt;
        valence[a]--;  valence[b]--;  valence[c]++;  valence[d]++;
        turned++;
        break;
      }
      if (!turned) break;
    }
  }

  namespace { Vec east(const Vec&) { return {1, 0, 0}; } }         // for surfaces that can be seen from above

  void Mesh::build(const std::function<Vec(const Vec&)>& reference)
  {
    const int n = size(), f = static_cast<int>(triangles.size());
    std::unordered_map<Pair, int> across;
    across.reserve(4 * triangles.size());
    std::vector<int> some(n, -1);                            // a neighbour to begin with
    normal.assign(n, {});
    for (int t = 0; t < f; t++)
    {
      const auto& c = triangles[t];
      const Vec up = cross(way(at[c[0]], at[c[1]]), way(at[c[0]], at[c[2]]));
      for (int k = 0; k < 3; k++)
      {
        const int a = c[k], b = c[(k + 1) % 3], d = c[(k + 2) % 3];
        if (!across.emplace(pair(a, b), t).second) throw std::logic_error("Two triangles have the same side.");
        if (some[a] < 0) some[a] = b;
        const Vec u = way(at[a], at[b]), v = way(at[a], at[d]);
        normal[a] = normal[a] + unit(up) * corner(norm(u), norm(v), norm(v - u));
      }
    }
    for (int v = 0; v < n; v++) if (some[v] < 0) throw std::logic_error("A point has no triangle.");
    const auto triangle = [&](int a, int b) { const auto i = across.find(pair(a, b));  return i == across.end() ? -1 : i->second; };
    const auto third = [&](int t, int a, int b) { for (int v : triangles[t]) if (v != a && v != b) return v;  return -1; };

    // Go around every vertex. The angle of each edge that leaves it is kept.
    std::unordered_map<Pair, double> angles;
    angles.reserve(4 * triangles.size());
    first.resize(n);
    second.resize(n);
    along.assign(n, 0);
    wall.assign(n, 0);
    gauss.assign(n, 0);
    area.assign(n, 0);
    std::vector<int> order;
    std::vector<double> at_corner;
    for (int v = 0; v < n; v++)
    {
      normal[v] = unit(normal[v]);
      int begin = some[v];
      bool open = false;
      for (int b = begin;;)                                  // backwards, until there is a wall or the first one again
      {
        const int t = triangle(b, v);
        if (t < 0) { begin = b;  open = true;  break; }
        b = third(t, b, v);
        if (b == begin) break;
      }
      order.clear();
      at_corner.clear();
      double sum = 0;
      for (int b = begin;;)
      {
        order.push_back(b);
        at_corner.push_back(sum);
        const int t = triangle(v, b);
        if (t < 0) break;
        const int c = third(t, v, b);
        const double u = norm(way(at[v], at[b])), w = norm(way(at[v], at[c]));
        sum += corner(u, w, norm(way(at[b], at[c])));
        if (c == begin) break;
        b = c;
      }
      const double stretch = open ? 1 : 2 * PI / sum;
      const Vec lead = way(at[v], at[order[0]]);
      double offset = 0;
      if (reference)
      {
        const Vec zero = reference(at[v]);
        first[v] = unit(zero - normal[v] * dot(zero, normal[v]));
        second[v] = cross(normal[v], first[v]);
        offset = std::atan2(dot(lead, second[v]), dot(lead, first[v]));
      }
      else
      {
        first[v] = unit(lead - normal[v] * dot(lead, normal[v]));
        second[v] = cross(normal[v], first[v]);
      }
      for (std::size_t k = 0; k < order.size(); k++) angles[pair(v, order[k])] = offset + stretch * at_corner[k];
      if (open)
      {
        wall[v] = 1;
        along[v] = offset + 0.5 * (sum - PI);                // between the edge that leaves and the one that arrives
      }
      else gauss[v] = 2 * PI - sum;
    }

    curvature.assign(f, 0);
    sides.assign(f, {-1, -1, -1});
    edges.clear();
    std::unordered_map<Pair, int> known;
    known.reserve(2 * triangles.size());
    for (int t = 0; t < f; t++)
    {
      const auto& c = triangles[t];
      const Vec u = way(at[c[0]], at[c[1]]), w = way(at[c[0]], at[c[2]]);
      const double s[3] = {norm(u), norm(w - u), norm(w)}, whole = 0.5 * norm(cross(u, w));
      double sum = -PI;
      for (int k = 0; k < 3; k++)
      {
        const int a = c[k], b = c[(k + 1) % 3], d = c[(k + 2) % 3];
        double inside = angles[pair(a, d)] - angles[pair(a, b)];
        if (inside < -1e-9) inside += 2 * PI;
        sum += inside;
        area[a] += whole / 3;
        const double here = s[k], next = s[(k + 1) % 3], last = s[(k + 2) % 3], cot = (next * next + last * last - here * here) / (4 * whole);
        const auto found = known.find(pair(b, a));
        if (found == known.end())
        {
          known[pair(a, b)] = sides[t][k] = static_cast<int>(edges.size());
          edges.push_back({a, b, 0.5 * cot, wrap(angles[pair(a, b)] - angles[pair(b, a)] + PI), t, -1});
        }
        else
        {
          sides[t][k] = found->second;
          edges[found->second].weight += 0.5 * cot;
          edges[found->second].right = t;
        }
      }
      curvature[t] = sum;
    }
    if (flat)
    {
      for (auto& e : edges) e.turn = 0;                      // it is only a rounding error
      std::fill(curvature.begin(), curvature.end(), 0);
      std::fill(gauss.begin(), gauss.end(), 0);
    }
    for (int v = 0; v < n; v++) gauss[v] /= area[v];
    euler = n - static_cast<int>(edges.size()) + f;

    start.assign(n + 1, 0);
    for (const auto& e : edges) { start[e.a + 1]++;  start[e.b + 1]++; }
    std::partial_sum(start.begin(), start.end(), start.begin());
    other.resize(2 * edges.size());
    by.resize(2 * edges.size());
    std::vector<int> next(start.begin(), start.end() - 1);
    for (int i = 0; i < static_cast<int>(edges.size()); i++)
    {
      const auto& e = edges[i];
      other[next[e.a]] = e.b;  by[next[e.a]++] = i;
      other[next[e.b]] = e.a;  by[next[e.b]++] = i;
    }

    // Two walls: the one that is closer to the axis is the inner one
    double least = 1e300, most = 0;
    for (int v = 0; v < n; v++) if (wall[v]) { const double r = std::hypot(at[v].x, at[v].y);  least = std::min(least, r);  most = std::max(most, r); }
    if (most > 1.05 * least) for (int v = 0; v < n; v++) if (wall[v] && std::hypot(at[v].x, at[v].y) < 0.5 * (least + most)) wall[v] = 2;
  }

  void Mesh::choose_marks(int columns, bool square)
  {
    const int n = size();
    marks.clear();
    levels.clear();
    std::vector<char> taken(n, 0);
    for (int gap : {8, 4, 2, 1})
    {
      if (columns)                                           // regular points: every so many of them in both directions
      {
        const int rows = n / columns;
        if (columns % gap == 0 && rows % (2 * gap) == 0) for (int v = 0; v < n; v++)
        {
          const int j = v / columns, i = v % columns - (square ? 0 : j / 2);
          if (!taken[v] && j % gap == 0 && ((i % gap) + gap) % gap == 0) { taken[v] = 1;  marks.push_back(v); }
        }
      }
      else if (gap == 1) { for (int v = 0; v < n; v++) if (!taken[v]) marks.push_back(v); }
      else
      {
        std::map<std::array<int, 3>, std::vector<int>> cells;
        const auto cell = [&](const Vec& p) { return std::array<int, 3>{static_cast<int>(std::floor(p.x / gap)), static_cast<int>(std::floor(p.y / gap)), static_cast<int>(std::floor(p.z / gap))}; };
        const auto put = [&](int v) { cells[cell(at[v])].push_back(v); };
        for (int v : marks) put(v);
        for (int v = 0; v < n; v++)
        {
          if (taken[v]) continue;
          const auto c = cell(at[v]);
          bool free = true;
          for (int i = -1; i <= 1 && free; i++) for (int j = -1; j <= 1 && free; j++) for (int k = -1; k <= 1 && free; k++)
          {
            const auto found = cells.find({c[0] + i, c[1] + j, c[2] + k});
            if (found != cells.end()) for (int o : found->second) if (norm(at[o] - at[v]) < 0.96 * gap && dot(normal[o], normal[v]) > 0) { free = false;  break; }
          }
          if (!free) continue;
          taken[v] = 1;
          marks.push_back(v);
          put(v);
        }
      }
      levels.push_back(static_cast<int>(marks.size()));
    }
  }

  // --------------------------------------------------------------------------------------------------------------- flat boxes

  Mesh Mesh::box(int n)
  {
    if (n < 16 || n % 16) throw std::invalid_argument("The number of points on a side has to be a multiple of 16.");
    Mesh m;
    const int rows = 8 * static_cast<int>(std::round(n / TALL / 8));
    m.flat = true;
    m.length = n;
    m.height = rows * TALL;
    m.extent = 0.5 * n;
    const auto place = [](int i, int j) { return Vec{i + 0.5 * (j & 1), j * TALL, 0}; };
    for (int j = 0; j < rows; j++) for (int i = 0; i < n; i++) m.at.push_back(place(i, j));
    const auto id = [&](int i, int j) { return ((j + rows) % rows) * n + ((i % n) + n) % n; };
    for (int j = 0; j < rows; j++) for (int i = 0; i < n; i++)
    {
      const int up = i + (j & 1);                            // the point above and to the right
      m.triangles.push_back({id(i, j), id(i + 1, j), id(up, j + 1)});
      m.triangles.push_back({id(i, j), id(up, j + 1), id(up - 1, j + 1)});
    }
    m.build(east);
    m.choose_marks(n);
    // One more column at each side. The picture cuts off what is outside the box.
    const int wide = n + 3;
    for (int j = 0; j <= rows; j++) for (int i = -1; i <= n + 1; i++) { m.shown.at.push_back(place(i, j));  m.shown.from.push_back(id(i, j)); }
    for (int j = 0; j < rows; j++) for (int i = 0; i + 1 < wide; i++)
    {
      const int a = j * wide + i, up = a + wide + (j & 1);
      if (i + (j & 1) < wide) m.shown.triangles.push_back({a, a + 1, up});
      if (i + (j & 1) > 0) m.shown.triangles.push_back({a, up, up - 1});
    }
    m.shown.normal.assign(m.shown.at.size(), {0, 0, 1});
    return m;
  }

  Mesh Mesh::square(int n)
  {
    if (n < 8 || n % 2) throw std::invalid_argument("The number of sites on a side has to be even, and at least 8.");
    Mesh m;
    m.flat = m.squares = true;
    m.length = m.height = n;
    m.extent = 0.5 * n;
    const auto id = [&](int i, int j) { return (j % n) * n + i % n; };
    for (int j = 0; j < n; j++) for (int i = 0; i < n; i++)
    {
      m.at.push_back({i + 0.5, j + 0.5, 0});
      m.triangles.push_back({id(i, j), id(i + 1, j), id(i + 1, j + 1)});
      m.triangles.push_back({id(i, j), id(i + 1, j + 1), id(i, j + 1)});
      const int k = static_cast<int>(m.shown.at.size());
      for (const auto& [x, y] : {std::array<int, 2>{0, 0}, {1, 0}, {1, 1}, {0, 1}}) { m.shown.at.push_back({static_cast<double>(i + x), static_cast<double>(j + y), 0});  m.shown.from.push_back(j * n + i); }
      m.shown.triangles.push_back({k, k + 1, k + 2});
      m.shown.triangles.push_back({k, k + 2, k + 3});
    }
    m.shown.normal.assign(m.shown.at.size(), {0, 0, 1});
    m.build(east);
    m.choose_marks(n, true);
    return m;
  }

  std::vector<double> Mesh::smooth_curvature() const
  {
    std::vector<double> k(gauss), flow(gauss.size());
    double most = 0;
    std::vector<double> all(size(), 0);
    for (const Edge& e : edges) { all[e.a] += e.weight;  all[e.b] += e.weight; }
    for (int v = 0; v < size(); v++) most = std::max(most, all[v] / area[v]);
    for (int step = 0; step < 12; step++)                    // it flows to the neighbours, and the sum stays the same
    {
      std::fill(flow.begin(), flow.end(), 0);
      for (const Edge& e : edges) { const double f = e.weight * (k[e.b] - k[e.a]);  flow[e.a] += f;  flow[e.b] -= f; }
      for (int v = 0; v < size(); v++) k[v] += flow[v] / area[v] / most;
    }
    return k;
  }

  // ---------------------------------------------------------------------------------------------------- surfaces of revolution

  Mesh Mesh::turned(const std::vector<std::array<double, 2>>& rings, bool closed)
  {
    Mesh m;
    const int k = static_cast<int>(rings.size());
    std::vector<int> begin, count;
    for (int r = 0; r < k; r++)
    {
      const auto [radius, z] = rings[r];
      const int c = radius < 1e-6 ? 1 : std::max(4, static_cast<int>(std::round(2 * PI * radius)));
      begin.push_back(m.size());
      count.push_back(c);
      for (int i = 0; i < c; i++) { const double a = 2 * PI * (i + 0.5 * (r & 1)) / c;  m.at.push_back(c == 1 ? Vec{0, 0, z} : Vec{radius * std::cos(a), radius * std::sin(a), z}); }
    }
    for (int r = 0; r + 1 < k + (closed ? 1 : 0); r++)
    {
      const int s = (r + 1) % k, na = count[r], nb = count[s], a = begin[r], b = begin[s];
      if (na == 1) { for (int i = 0; i < nb; i++) m.triangles.push_back({a, b + i, b + (i + 1) % nb});  continue; }
      if (nb == 1) { for (int i = 0; i < na; i++) m.triangles.push_back({a + i, b, a + (i + 1) % na});  continue; }
      const double fa = 0.5 * (r & 1), fb = 0.5 * (s & 1);
      for (int i = 0, j = 0; i < na || j < nb;)
      {
        const bool first = j == nb || (i < na && (i + 1 + fa) / na <= (j + 1 + fb) / nb);
        if (first) { m.triangles.push_back({a + i % na, b + j % nb, a + (i + 1) % na});  i++; }
        else { m.triangles.push_back({a + i % na, b + j % nb, b + (j + 1) % nb});  j++; }
      }
    }
    return m;
  }

  template <typename F> std::vector<std::array<double, 2>> Mesh::equal(F f, double gap, bool closed)
  {
    constexpr int FINE = 20000;
    std::vector<double> s(FINE + 1, 0);
    auto last = f(0.0);
    for (int i = 1; i <= FINE; i++)
    {
      const auto here = f(static_cast<double>(i) / FINE);
      s[i] = s[i - 1] + std::hypot(here[0] - last[0], here[1] - last[1]);
      last = here;
    }
    int pieces = std::max(3, static_cast<int>(std::round(s[FINE] / gap)));
    if (closed) pieces += pieces & 1;                        // every other ring is turned by half a step
    std::vector<std::array<double, 2>> out;
    for (int k = 0; k < pieces + (closed ? 0 : 1); k++)
    {
      const double wanted = s[FINE] * k / pieces;
      const auto i = std::min<std::ptrdiff_t>(FINE - 1, std::max<std::ptrdiff_t>(0, std::upper_bound(s.begin(), s.end(), wanted) - s.begin() - 1));
      const double part = k == pieces ? 1 : (wanted - s[i]) / std::max(1e-300, s[i + 1] - s[i]);
      out.push_back(k == pieces ? f(1.0) : f((i + part) / FINE));
    }
    return out;
  }

  template <typename F> Mesh Mesh::profile(int n, F f, bool closed, double gap)
  {
    double area = 0;
    constexpr int FINE = 20000;
    auto last = f(0.0, 0.5 * n);
    for (int i = 1; i <= FINE; i++)
    {
      const auto here = f(static_cast<double>(i) / FINE, 0.5 * n);
      area += PI * (here[0] + last[0]) * std::hypot(here[0] - last[0], here[1] - last[1]);
      last = here;
    }
    const double size = std::sqrt(TALL * n * n / area);
    Mesh m = turned(equal([&](double t) { const auto p = f(t, size);  return std::array<double, 2>{p[0] * size, p[1] * size}; }, gap, closed), closed);
    m.extent = size;
    return m;
  }

  namespace
  {
    void possible(int n) { if (n < 16 || n > 256) throw std::invalid_argument("The surface has to have between 16 and 256 points across."); }
    void between(double x, double low, double high, const std::string& what)
    {
      if (!(x >= low && x <= high)) throw std::invalid_argument("The " + what + " is not possible.");
    }
    void show_all(Mesh& m)
    {
      m.shown.at = m.at;
      m.shown.normal = m.normal;
      m.shown.triangles = m.triangles;
      m.shown.from.resize(m.at.size());
      std::iota(m.shown.from.begin(), m.shown.from.end(), 0);
    }
  }

  Mesh Mesh::disc(int n)
  {
    possible(n);
    Mesh m = profile(n, [](double t, double) { return std::array<double, 2>{t, 0}; }, false);
    m.flat = true;
    m.improve();
    m.build(east);
    m.choose_marks();
    show_all(m);
    return m;
  }

  Mesh Mesh::ring(int n, double hole)
  {
    possible(n);
    between(hole, 0.05, 0.9, "size of the hole");
    Mesh m = profile(n, [hole](double t, double) { return std::array<double, 2>{hole + (1 - hole) * t, 0}; }, false);
    m.flat = true;
    m.improve();
    m.build(east);
    m.choose_marks();
    show_all(m);
    return m;
  }

  Mesh Mesh::sphere(int n)
  {
    possible(n);
    // An icosahedron, with every side cut into f pieces
    const int f = std::max(2, static_cast<int>(std::round(n / std::sqrt(10.0))));
    const double g = (1 + std::sqrt(5.0)) / 2, radius = std::sqrt(TALL * (10.0 * f * f + 2) / (4 * PI));
    std::vector<Vec> c;
    for (double s : {-1.0, 1.0}) for (double q : {-g, g}) { c.push_back({0, s, q});  c.push_back({s, q, 0});  c.push_back({q, 0, s}); }
    Mesh m;
    std::map<std::array<int, 3>, int> known;
    const auto point = [&](const Vec& p)
    {
      const Vec u = unit(p);
      const std::array<int, 3> key = {static_cast<int>(std::round(u.x * 1e6)), static_cast<int>(std::round(u.y * 1e6)), static_cast<int>(std::round(u.z * 1e6))};
      for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) { const auto found = known.find({key[0] + i, key[1] + j, key[2] + k});  if (found != known.end()) return found->second; }
      known[key] = m.size();
      m.at.push_back(u * radius);
      return m.size() - 1;
    };
    for (int a = 0; a < 12; a++) for (int b = a + 1; b < 12; b++) for (int d = b + 1; d < 12; d++)
    {
      if (std::abs(norm(c[a] - c[b]) - 2) > 1e-6 || std::abs(norm(c[b] - c[d]) - 2) > 1e-6 || std::abs(norm(c[a] - c[d]) - 2) > 1e-6) continue;
      const bool out = dot(cross(c[b] - c[a], c[d] - c[a]), c[a]) > 0;
      const Vec A = c[a], B = out ? c[b] : c[d], D = out ? c[d] : c[b];
      // Points along the great circles, so that the triangles have nearly the same size everywhere
      const auto on = [&](const Vec& p, const Vec& q, double t) { const Vec u = unit(p), v = unit(q);  const double angle = std::acos(std::clamp(dot(u, v), -1.0, 1.0));  return angle < 1e-9 ? u : (u * std::sin((1 - t) * angle) + v * std::sin(t * angle)) * (1 / std::sin(angle)); };
      std::vector<std::vector<int>> id(f + 1);
      for (int i = 0; i <= f; i++)
      {
        const Vec left = on(A, B, static_cast<double>(i) / f), right = on(A, D, static_cast<double>(i) / f);
        for (int j = 0; j <= i; j++)
        {
          // The mean of the three ways to get there, so that the result does not depend on the corner one starts from
          Vec p = i ? on(left, right, static_cast<double>(j) / i) : unit(A);
          const int u = f - i, v = i - j, w = j;             // how close it is to A, B and D
          if (u + w > 0) p = p + on(on(B, D, static_cast<double>(u + w) / f), on(B, A, static_cast<double>(u + w) / f), static_cast<double>(u) / (u + w));
          else p = p + unit(B);
          if (u + v > 0) p = p + on(on(D, A, static_cast<double>(u + v) / f), on(D, B, static_cast<double>(u + v) / f), static_cast<double>(v) / (u + v));
          else p = p + unit(D);
          id[i].push_back(point(p));
        }
      }
      for (int i = 0; i < f; i++) for (int j = 0; j <= i; j++)
      {
        m.triangles.push_back({id[i][j], id[i + 1][j], id[i + 1][j + 1]});
        if (j < i) m.triangles.push_back({id[i][j], id[i + 1][j + 1], id[i][j + 1]});
      }
    }
    m.extent = radius;
    m.build();
    m.choose_marks();
    show_all(m);
    return m;
  }

  Mesh Mesh::ellipsoid(int n, double aspect)
  {
    possible(n);
    between(aspect, 0.2, 5, "shape of the ellipsoid");
    Mesh m = profile(n, [aspect](double t, double) { return std::array<double, 2>{t == 0 || t == 1 ? 0 : std::sin(PI * t), aspect * std::cos(PI * t)}; }, false);
    m.improve();
    m.build();
    m.choose_marks();
    show_all(m);
    return m;
  }

  Mesh Mesh::torus(int n, double aspect)
  {
    possible(n);
    between(aspect, 1.1, 10, "shape of the torus");
    Mesh m = profile(n, [aspect](double t, double) { return std::array<double, 2>{aspect + std::sin(2 * PI * t), std::cos(2 * PI * t)}; }, true);
    m.improve();
    m.build([](const Vec& r) { return Vec{-r.y, r.x, 0}; });                      // around the hole
    m.choose_marks();
    show_all(m);
    return m;
  }

  Mesh Mesh::bump(int n, double aspect)
  {
    possible(n);
    between(aspect, 0, 3, "height of the bump");
    // A bell curve with the width 1, and a flat part around it
    constexpr double EDGE = 3.6;
    Mesh m = profile(n, [aspect](double t, double) { const double r = EDGE * t;  return std::array<double, 2>{r, aspect * std::exp(-0.5 * r * r)}; }, false);
    m.improve();
    m.build(east);
    m.choose_marks();
    show_all(m);
    return m;
  }

  Mesh Mesh::cone(int n, double missing)
  {
    possible(n);
    between(missing, 0, 0.85, "opening of the cone");
    // The tip is a little round, so that its curvature is spread over some triangles
    const double sine = 1 - missing, steep = std::sqrt(1 - sine * sine) / sine;
    Mesh m = profile(n, [=](double t, double size) { const double r = sine * t, round = 1.5 * sine / size;  return std::array<double, 2>{r, -steep * std::sqrt(r * r + round * round)}; }, false);
    double low = 1e300, high = -1e300;
    for (const auto& p : m.at) { low = std::min(low, p.z);  high = std::max(high, p.z); }
    for (auto& p : m.at) p.z -= 0.5 * (low + high);
    m.improve();
    m.build(east);
    m.choose_marks();
    show_all(m);
    return m;
  }

  // -------------------------------------------------------------------------------------------------- a surface with two holes

  namespace
  {
    /** The points at which the function is zero, as triangles. The space is cut into cubes with sides h, and each of them into six
        tetrahedra. The triangles are not good yet. */
    void cut_out(double h, std::vector<Vec>& at, std::vector<Triangle>& triangles)
    {
      const Vec corner{-0.35 - 0.31 * h, -0.95 - 0.17 * h, -0.3 - 0.23 * h};
      const int nx = static_cast<int>(2.75 / h) + 2, ny = static_cast<int>(1.95 / h) + 2, nz = static_cast<int>(0.65 / h) + 2;
      const auto id = [&](int i, int j, int k) { return (k * ny + j) * nx + i; };
      const auto place = [&](int g) { return corner + Vec{(g % nx) * h, (g / nx % ny) * h, (g / nx / ny) * h}; };
      std::vector<double> value(static_cast<std::size_t>(nx) * ny * nz);
      for (std::size_t g = 0; g < value.size(); g++) value[g] = pretzel_value(place(static_cast<int>(g)));
      std::unordered_map<Pair, int> known;
      const auto point = [&](int a, int b)
      {
        if (a > b) std::swap(a, b);
        const auto [found, fresh] = known.emplace(pair(a, b), static_cast<int>(at.size()));
        if (fresh) { const double t = std::clamp(value[a] / (value[a] - value[b]), 0.05, 0.95);  at.push_back(place(a) * (1 - t) + place(b) * t); }
        return found->second;
      };
      const auto add = [&](int a, int b, int c, const Vec& out)
      {
        if (dot(cross(at[b] - at[a], at[c] - at[a]), out) < 0) std::swap(b, c);
        triangles.push_back({a, b, c});
      };
      const int orders[6][3] = {{0, 1, 2}, {0, 2, 1}, {1, 0, 2}, {1, 2, 0}, {2, 0, 1}, {2, 1, 0}};
      for (int k = 0; k + 1 < nz; k++) for (int j = 0; j + 1 < ny; j++) for (int i = 0; i + 1 < nx; i++) for (const auto& order : orders)
      {
        int c[3] = {i, j, k}, in[4], out[4], ni = 0, no = 0;
        for (int s = 0; s < 4; s++)
        {
          const int g = id(c[0], c[1], c[2]);
          if (value[g] < 0) in[ni++] = g; else out[no++] = g;
          if (s < 3) c[order[s]]++;
        }
        if (!ni || !no) continue;
        Vec away;
        for (int a = 0; a < no; a++) away = away + place(out[a]) * (1.0 / no);
        for (int a = 0; a < ni; a++) away = away - place(in[a]) * (1.0 / ni);
        if (ni == 1) add(point(in[0], out[0]), point(in[0], out[1]), point(in[0], out[2]), away);
        else if (no == 1) add(point(in[0], out[0]), point(in[1], out[0]), point(in[2], out[0]), away);
        else
        {
          const int p = point(in[0], out[0]), q = point(in[0], out[1]), r = point(in[1], out[1]), s = point(in[1], out[0]);
          add(p, q, r, away);
          add(p, r, s, away);
        }
      }
    }

    void onto(Vec& p) { for (int i = 0; i < 4; i++) { const Vec g = pretzel_slope(p);  p = p - g * (pretzel_value(p) / dot(g, g)); } }

    /** Cut long edges, take short ones away, and turn others, until all are about as long as wanted and most points have six neighbours */
    void even_out(std::vector<Vec>& at, std::vector<Triangle>& triangles, double wanted)
    {
      const auto far = [&](int a, int b) { return norm(at[a] - at[b]); };
      const auto third = [&](int t, int a, int b) { for (int v : triangles[t]) if (v != a && v != b) return v;  return -1; };
      std::unordered_map<Pair, int> across;
      const auto look = [&] { across.clear();  for (int t = 0; t < static_cast<int>(triangles.size()); t++) for (int k = 0; k < 3; k++) across[pair(triangles[t][k], triangles[t][(k + 1) % 3])] = t; };
      for (int round = 0; round < 24; round++)
      {
        // Long edges
        look();
        std::vector<char> touched(triangles.size(), 0);
        for (int t = 0, all = static_cast<int>(triangles.size()); t < all; t++) for (int k = 0; k < 3 && !touched[t]; k++)
        {
          const int a = triangles[t][k], b = triangles[t][(k + 1) % 3], s = across[pair(b, a)];
          if (far(a, b) < 1.33 * wanted || touched[s]) continue;
          const int c = third(t, a, b), d = third(s, a, b), m = static_cast<int>(at.size());
          at.push_back((at[a] + at[b]) * 0.5);
          onto(at.back());
          triangles[t] = {a, m, c};
          triangles[s] = {b, m, d};
          triangles.push_back({m, b, c});
          triangles.push_back({m, a, d});
          touched[t] = touched[s] = 1;
        }
        // Short edges
        look();
        std::vector<std::vector<int>> around(at.size());
        for (int t = 0; t < static_cast<int>(triangles.size()); t++) for (int v : triangles[t]) around[v].push_back(t);
        touched.assign(triangles.size(), 0);
        std::vector<int> becomes(at.size());
        std::iota(becomes.begin(), becomes.end(), 0);
        std::vector<char> gone(triangles.size(), 0);
        for (int t = 0; t < static_cast<int>(triangles.size()); t++) for (int k = 0; k < 3 && !touched[t]; k++)
        {
          const int a = triangles[t][k], b = triangles[t][(k + 1) % 3];
          if (far(a, b) > 0.76 * wanted) continue;
          bool free = true;
          for (int v : {a, b}) for (int s : around[v]) free = free && !touched[s];
          if (!free) continue;
          std::vector<int> na, nb, both;
          for (int s : around[a]) for (int v : triangles[s]) if (v != a) na.push_back(v);
          for (int s : around[b]) for (int v : triangles[s]) if (v != b) nb.push_back(v);
          for (auto* list : {&na, &nb}) { std::sort(list->begin(), list->end());  list->erase(std::unique(list->begin(), list->end()), list->end()); }
          std::set_intersection(na.begin(), na.end(), nb.begin(), nb.end(), std::back_inserter(both));
          if (both.size() != 2 || na.size() + nb.size() > 14) continue;
          Vec middle = (at[a] + at[b]) * 0.5;
          onto(middle);
          for (int v : na) free = free && (v == b || norm(at[v] - middle) < 1.33 * wanted);
          for (int v : nb) free = free && (v == a || norm(at[v] - middle) < 1.33 * wanted);
          if (!free) continue;
          at[a] = middle;
          becomes[b] = a;
          for (int v : {a, b}) for (int s : around[v]) touched[s] = 1;
          gone[t] = gone[across[pair(b, a)]] = 1;
        }
        std::vector<int> fresh(at.size(), -1);
        int count = 0;
        for (std::size_t v = 0; v < at.size(); v++) if (becomes[v] == static_cast<int>(v)) { at[count] = at[v];  fresh[v] = count++; }
        at.resize(count);
        std::vector<Triangle> rest;
        for (std::size_t t = 0; t < triangles.size(); t++) if (!gone[t]) { Triangle c = triangles[t];  for (int& v : c) v = fresh[becomes[v]];  rest.push_back(c); }
        triangles.swap(rest);
        // Edges that should connect the other two points
        look();
        std::vector<int> valence(at.size(), 0);
        for (const auto& t : triangles) for (int v : t) valence[v]++;
        for (int t = 0; t < static_cast<int>(triangles.size()); t++) for (int k = 0; k < 3; k++)
        {
          const int a = triangles[t][k], b = triangles[t][(k + 1) % 3], s = across[pair(b, a)], c = third(t, a, b), d = third(s, a, b);
          const auto off = [&](int v, int more) { const int o = valence[v] + more - 6;  return o * o; };
          if (c == d || valence[a] < 5 || valence[b] < 5 || across.count(pair(c, d)) || across.count(pair(d, c)) || far(c, d) > 1.5 * wanted) continue;
          if (off(a, -1) + off(b, -1) + off(c, 1) + off(d, 1) >= off(a, 0) + off(b, 0) + off(c, 0) + off(d, 0)) continue;
          across.erase(pair(a, b));
          across.erase(pair(b, a));
          triangles[t] = {c, a, d};
          triangles[s] = {d, b, c};
          for (int tt : {t, s}) for (int i = 0; i < 3; i++) across[pair(triangles[tt][i], triangles[tt][(i + 1) % 3])] = tt;
          valence[a]--;  valence[b]--;  valence[c]++;  valence[d]++;
          break;
        }
        // Every point to the middle of its neighbours, along the surface
        for (int again = 0; again < 3; again++)
        {
          std::vector<Vec> middle(at.size());
          std::vector<int> number(at.size(), 0);
          for (const auto& t : triangles) for (int k = 0; k < 3; k++) { middle[t[k]] = middle[t[k]] + at[t[(k + 1) % 3]];  number[t[k]]++; }
          for (std::size_t v = 0; v < at.size(); v++)
          {
            const Vec up = unit(pretzel_slope(at[v])), d = middle[v] * (1.0 / number[v]) - at[v];
            at[v] = at[v] + (d - up * dot(d, up)) * 0.7;
            onto(at[v]);
          }
        }
      }
    }
  }

  Mesh Mesh::pretzel(int n)
  {
    possible(n);
    Mesh rough;
    cut_out(0.03, rough.at, rough.triangles);
    const double scale = std::sqrt(TALL * n * n / rough.total_area());
    Mesh m;
    cut_out(1.2 / scale, m.at, m.triangles);
    even_out(m.at, m.triangles, 1 / scale);
    for (auto& p : m.at) p = (p - Vec{1, 0, 0}) * scale;
    m.improve();
    m.extent = scale;
    m.build();
    m.choose_marks();
    show_all(m);
    return m;
  }
}
