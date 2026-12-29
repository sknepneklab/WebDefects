/* This file is part of WebDefects. */

#include "field.hpp"

#include <algorithm>

namespace webdefects
{
  Field::Field(Mesh mesh, int p, unsigned seed) : Model(std::move(mesh), seed), _p(p)
  {
    if (p < 1 || p > 6 || p == 5) throw std::invalid_argument("The symmetry has to be 1, 2, 3, 4 or 6.");
    const int n = _mesh.size();
    _re.assign(n, 1);
    _im.assign(n, 0);
    _new_re = _re;
    _new_im = _im;
    _held.assign(n, 0);
    _all.assign(n, 0);
    for (int v = 0; v < n; v++) for (int k = _mesh.start[v]; k < _mesh.start[v + 1]; k++)
    {
      const Edge& e = _mesh.edges[_mesh.by[k]];
      const double turn = e.a == v ? e.turn : -e.turn;
      _weight.push_back(e.weight);
      _cos.push_back(e.weight * std::cos(p * turn));
      _sin.push_back(e.weight * std::sin(p * turn));
      _all[v] += e.weight;
    }
    set_step();
  }

  void Field::core(double xi)
  {
    if (!(xi >= 0.5 && xi <= 20)) throw std::invalid_argument("The size of the core has to be between 0.5 and 20.");
    _xi = xi;
    set_step();
  }

  void Field::contrast(double kappa)
  {
    if (!(std::abs(kappa) <= 0.9)) throw std::invalid_argument("The contrast has to be between -0.9 and 0.9.");
    if (kappa != 0 && _p > 2) throw std::invalid_argument("Splay and bend can only cost different energies for p = 1 and p = 2.");
    _kappa = kappa;
    set_step();
    if (kappa == 0 || !_pieces.empty()) return;
    // The slope of a field that is linear in a triangle. The directions at the corners are first carried into the frame of the triangle.
    for (const auto& t : _mesh.triangles)
    {
      Piece piece;
      const Vec a = _mesh.way(_mesh.at[t[0]], _mesh.at[t[1]]), b = _mesh.way(_mesh.at[t[0]], _mesh.at[t[2]]), up = cross(a, b);
      piece.area = 0.5 * norm(up);
      const Vec z = unit(up), x = _mesh.flat ? Vec{1, 0, 0} : unit(a), y = cross(z, x);
      const Vec side[3] = {b - a, b * -1.0, a};              // opposite to each corner, counterclockwise
      for (int k = 0; k < 3; k++)
      {
        piece.v[k] = t[k];
        const Vec g = cross(z, side[k]) * (1 / (2 * piece.area));
        piece.gx[k] = dot(g, x);
        piece.gy[k] = dot(g, y);
        double turn = 0;
        if (!_mesh.flat)
        {
          // The mean of both sides at this corner, which differ a little because angles were stretched
          double sum[2];
          for (int i = 0; i < 2; i++)
          {
            const int o = t[(k + 1 + i) % 3];
            const Vec d = _mesh.way(_mesh.at[t[k]], _mesh.at[o]);
            sum[i] = std::atan2(dot(d, y), dot(d, x)) - _mesh.angle(t[k], d);
          }
          turn = sum[0] + 0.5 * wrap(sum[1] - sum[0]);
        }
        piece.c[k] = std::cos(_p * turn);
        piece.s[k] = std::sin(_p * turn);
      }
      _pieces.push_back(piece);
    }
  }

  void Field::walls(Hold outer, Hold inner)
  {
    _outer = outer;
    _inner = inner;
    hold();
  }

  /** Directions on a wall that holds them do not change. The angle in the mesh goes along the wall with the surface at the left. Here,
      "along" is counterclockwise and "across" is away from the middle, for the inner wall as well. */
  void Field::hold()
  {
    for (int v = 0; v < _mesh.size(); v++)
    {
      const Hold how = _mesh.wall[v] == 1 ? _outer : _mesh.wall[v] == 2 ? _inner : Hold::free;
      _held[v] = how != Hold::free;
      if (!_held[v]) continue;
      const double angle = _p * (_mesh.along[v] + (_mesh.wall[v] == 2 ? PI : 0) - (how == Hold::across ? 0.5 * PI : 0));
      _re[v] = std::cos(angle);
      _im[v] = std::sin(angle);
    }
  }

  void Field::set_step()
  {
    double most = 0;
    for (int v = 0; v < _mesh.size(); v++) most = std::max(most, 2 * _all[v] / _mesh.area[v]);
    _dt = 1.6 / (most * (1 + 1.5 * std::abs(_kappa)) + 2 / (_xi * _xi));
  }

  // --------------------------------------------------------------------------------------------------------------- how it begins

  void Field::aligned(double angle)
  {
    for (int v = 0; v < _mesh.size(); v++)
    {
      double here = angle;
      if (!_mesh.flat)
      {
        const Vec& r = _mesh.at[v];
        Vec along{std::cos(angle), std::sin(angle), 0};      // the same direction everywhere, as seen from above
        if (_mesh.euler == 2) along = {0, 0, 1};             // from pole to pole
        if (_mesh.euler == 0) along = {-r.y, r.x, 0};        // around the ring
        here = _mesh.angle(v, along) + (_mesh.euler == 2 || _mesh.euler == 0 ? angle : 0);
      }
      _re[v] = std::cos(_p * here);
      _im[v] = std::sin(_p * here);
    }
    hold();
  }

  void Field::random()
  {
    for (int v = 0; v < _mesh.size(); v++)
    {
      const double phase = 2 * PI * _random.uniform();
      _re[v] = 0.5 * std::cos(phase);
      _im[v] = 0.5 * std::sin(phase);
    }
    hold();
  }

  void Field::one(int charge, double turn)
  {
    if (_mesh.euler != 1 && !(_mesh.euler == 0 && _mesh.flat && _mesh.length == 0)) throw std::invalid_argument("A single defect needs a surface with a wall.");
    for (int v = 0; v < _mesh.size(); v++)
    {
      const Vec& at = _mesh.at[v];
      const double r = std::hypot(at.x, at.y), around = std::atan2(at.y, at.x), out = _mesh.angle(v, {at.x, at.y, 0});
      const double phase = _p * (out + turn) + (charge - _p) * around, s = r / std::sqrt(r * r + 3 * _xi * _xi);
      _re[v] = s * std::cos(phase);
      _im[v] = s * std::sin(phase);
    }
    hold();
  }

  std::vector<double> Field::state() const
  {
    std::vector<double> out(_re);
    out.insert(out.end(), _im.begin(), _im.end());
    return out;
  }

  void Field::state(const std::vector<double>& values)
  {
    const std::size_t n = _re.size();
    if (values.size() != 2 * n) throw std::invalid_argument("These directions do not belong to this surface.");
    for (std::size_t v = 0; v < n; v++) if (!(std::hypot(values[v], values[n + v]) < 5)) throw std::invalid_argument("These directions have values that are not possible.");
    _re.assign(values.begin(), values.begin() + static_cast<std::ptrdiff_t>(n));
    _im.assign(values.begin() + static_cast<std::ptrdiff_t>(n), values.end());
    hold();
  }

  // -------------------------------------------------------------------------------------------------------------- changes by hand

  void Field::turn(const std::vector<double>& by, const std::vector<Vec>& cores)
  {
    for (int v = 0; v < _mesh.size(); v++)
    {
      if (_held[v]) continue;
      double s = 1;
      for (const Vec& core : cores) { const Vec d = _mesh.way(core, _mesh.at[v]);  const double r2 = dot(d, d);  s *= std::sqrt(r2 / (r2 + 3 * _xi * _xi)); }
      const double c = s * std::cos(by[v]), q = s * std::sin(by[v]), re = _re[v], im = _im[v];
      _re[v] = c * re - q * im;
      _im[v] = c * im + q * re;
    }
  }

  void Field::insert(const Vec& plus, const Vec& minus, int charge)
  {
    // The middle of the core is not at a vertex. There the direction would be lost.
    const int a = nearest_triangle(_mesh, plus), b = nearest_triangle(_mesh, minus);
    turn(twist(_mesh, _held, a, b, 2 * PI * charge), {centre(_mesh, a), centre(_mesh, b)});
  }

  void Field::insert_single(const Vec& at, int charge)
  {
    const int a = nearest_triangle(_mesh, at);
    turn(twist(_mesh, _held, a, -1, 2 * PI * charge), {centre(_mesh, a)});
  }

  void Field::shift(const Vec& from, const Vec& to)
  {
    const Spot* best = nullptr;
    double least = 1e300;
    const auto all = spots(1.6 * _xi);
    for (const Spot& s : all) { const Vec d = _mesh.way(from, s.at);  if (const double r = dot(d, d); r < least) { least = r;  best = &s; } }
    if (!best || least > 16 * _xi * _xi) throw std::invalid_argument("There is no defect at this place.");
    const int here = nearest_triangle(_mesh, best->at), there = nearest_triangle(_mesh, to);
    if (here != there) turn(twist(_mesh, _held, there, here, 2 * PI * best->charge), {centre(_mesh, there)});
  }

  void Field::comb(const Vec& at, const Vec& direction, double radius)
  {
    if (!(radius > 0) || !(norm(direction) > 0)) throw std::invalid_argument("The comb needs a radius and a direction.");
    const Vec up = _mesh.normal[nearest_vertex(_mesh, at)];
    for (int v = 0; v < _mesh.size(); v++)
    {
      const double r = norm(_mesh.way(at, _mesh.at[v])) / radius;
      if (r >= 1 || _held[v] || dot(up, _mesh.normal[v]) < 0.2) continue;
      const double part = 0.6 * (1 - r * r), phase = _p * _mesh.angle(v, direction);
      double re = (1 - part) * _re[v] + part * std::cos(phase), im = (1 - part) * _im[v] + part * std::sin(phase);
      const double size = std::hypot(re, im), wanted = (1 - part) * std::hypot(_re[v], _im[v]) + part;
      if (size > 1e-6) { re *= wanted / size;  im *= wanted / size; }
      _re[v] = re;
      _im[v] = im;
    }
  }

  void Field::stir(const Vec& at, double radius)
  {
    if (!(radius > 0)) throw std::invalid_argument("This needs a radius.");
    const Vec up = _mesh.normal[nearest_vertex(_mesh, at)];
    for (int v = 0; v < _mesh.size(); v++)
    {
      if (norm(_mesh.way(at, _mesh.at[v])) >= radius || _held[v] || dot(up, _mesh.normal[v]) < 0.2) continue;
      const double phase = 2 * PI * _random.uniform();
      _re[v] = std::cos(phase);
      _im[v] = std::sin(phase);
    }
  }

  void Field::shake(double amount)
  {
    std::vector<float> noise(2 * _re.size());
    _random.normal(noise);
    for (std::size_t v = 0; v < _re.size(); v++) if (!_held[v]) { _re[v] += amount * noise[2 * v];  _im[v] += amount * noise[2 * v + 1]; }
  }

  // ------------------------------------------------------------------------------------------------------------------- the steps

  void Field::run(int steps)
  {
    const int n = _mesh.size();
    const int* start = _mesh.start.data();
    const int* other = _mesh.other.data();
    const double bulk = 1 / (_xi * _xi);
    std::vector<double> fx, fy;
    for (int i = 0; i < steps; i++)
    {
      if (_kappa != 0) { fx.assign(n, 0);  fy.assign(n, 0);  add_contrast(fx, fy); }
      for (int v = 0; v < n; v++)
      {
        const double a = _re[v], b = _im[v];
        double x = 0, y = 0;
        for (int k = start[v]; k < start[v + 1]; k++)
        {
          const int o = other[k];
          x += _cos[k] * _re[o] - _sin[k] * _im[o];
          y += _cos[k] * _im[o] + _sin[k] * _re[o];
        }
        x -= _all[v] * a;
        y -= _all[v] * b;
        if (_kappa != 0) { x -= fx[v];  y -= fy[v]; }
        const double g = _held[v] ? 0 : _dt, f = bulk * (1 - a * a - b * b), over = 1 / _mesh.area[v];
        _new_re[v] = a + g * (over * x + f * a);
        _new_im[v] = b + g * (over * y + f * b);
      }
      _re.swap(_new_re);
      _im.swap(_new_im);
    }
    _time += steps * _dt;
    _steps += steps;
  }

  /** With C + i D = exp(2 i theta) S^m, the term is kappa / 2 [ C (|psi_x|^2 - |psi_y|^2) + 2 D psi_x . psi_y ]. For p = 2, C + i D is psi,
      and for p = 1 it is psi squared. */
  double Field::contrast_of(const Piece& t) const
  {
    double xr = 0, xi = 0, yr = 0, yi = 0, mr = 0, mi = 0;
    for (int k = 0; k < 3; k++)
    {
      const double a = _re[t.v[k]], b = _im[t.v[k]], r = t.c[k] * a - t.s[k] * b, i = t.c[k] * b + t.s[k] * a;
      xr += t.gx[k] * r;  xi += t.gx[k] * i;  yr += t.gy[k] * r;  yi += t.gy[k] * i;  mr += r / 3;  mi += i / 3;
    }
    const double A = xr * xr + xi * xi - yr * yr - yi * yi, B = 2 * (xr * yr + xi * yi), C = _p == 2 ? mr : mr * mr - mi * mi, D = _p == 2 ? mi : 2 * mr * mi;
    return 0.5 * _kappa * t.area * (C * A + D * B);
  }

  void Field::add_contrast(std::vector<double>& fx, std::vector<double>& fy) const
  {
    for (const Piece& t : _pieces)
    {
      double r[3], i[3], xr = 0, xi = 0, yr = 0, yi = 0, mr = 0, mi = 0;
      for (int k = 0; k < 3; k++)
      {
        const double a = _re[t.v[k]], b = _im[t.v[k]];
        r[k] = t.c[k] * a - t.s[k] * b;
        i[k] = t.c[k] * b + t.s[k] * a;
        xr += t.gx[k] * r[k];  xi += t.gx[k] * i[k];  yr += t.gy[k] * r[k];  yi += t.gy[k] * i[k];  mr += r[k] / 3;  mi += i[k] / 3;
      }
      const double A = xr * xr + xi * xi - yr * yr - yi * yi, B = 2 * (xr * yr + xi * yi), C = _p == 2 ? mr : mr * mr - mi * mi, D = _p == 2 ? mi : 2 * mr * mi;
      const double w = _kappa * t.area, pr = w / 6 * (_p == 2 ? A : 2 * (mr * A + mi * B)), pi = w / 6 * (_p == 2 ? B : 2 * (mr * B - mi * A));
      const double ur = w * (C * xr + D * yr), ui = w * (C * xi + D * yi), vr = w * (D * xr - C * yr), vi = w * (D * xi - C * yi);
      for (int k = 0; k < 3; k++)
      {
        const double gr = ur * t.gx[k] + vr * t.gy[k] + pr, gi = ui * t.gx[k] + vi * t.gy[k] + pi;
        fx[t.v[k]] += t.c[k] * gr + t.s[k] * gi;             // back into the frame of the vertex
        fy[t.v[k]] += t.c[k] * gi - t.s[k] * gr;
      }
    }
  }

  // ------------------------------------------------------------------------------------------------------------- what there is to see

  std::vector<double> Field::phase() const
  {
    std::vector<double> out(_re.size());
    for (std::size_t v = 0; v < out.size(); v++) out[v] = std::atan2(_im[v], _re[v]);
    return out;
  }

  Field::Energy Field::energy(std::vector<double>* density) const
  {
    Energy e;
    const double unit = 1.0 / (_p * _p);
    if (density) density->assign(_re.size(), 0);
    for (int v = 0; v < _mesh.size(); v++) for (int k = _mesh.start[v]; k < _mesh.start[v + 1]; k++)
    {
      const int o = _mesh.other[k];
      const Edge& edge = _mesh.edges[_mesh.by[k]];
      if (edge.a != v) continue;
      const double w = _weight[k], x = w * _re[v] - _cos[k] * _re[o] + _sin[k] * _im[o], y = w * _im[v] - _cos[k] * _im[o] - _sin[k] * _re[o];
      const double here = std::abs(w) > 1e-12 ? 0.5 * unit * (x * x + y * y) / w : 0;
      e.stiff += here;
      if (density) { (*density)[v] += 0.5 * here;  (*density)[o] += 0.5 * here; }
    }
    for (int v = 0; v < _mesh.size(); v++)
    {
      const double q = 1 - _re[v] * _re[v] - _im[v] * _im[v], here = 0.25 * unit * _mesh.area[v] * q * q / (_xi * _xi);
      e.core += here;
      if (density) (*density)[v] += here;
    }
    if (_kappa != 0) for (const Piece& t : _pieces)
    {
      const double here = unit * contrast_of(t);
      e.contrast += here;
      if (density) for (int v : t.v) (*density)[v] += here / 3;
    }
    if (density) for (int v = 0; v < _mesh.size(); v++) (*density)[v] /= _mesh.area[v];
    return e;
  }

  /** Defects within the core of one count as one. The core of a large charge can even have triangles of the other sign. But two opposite
      defects that are about to meet stay two. */
  std::vector<Spot> Field::gathered(const std::vector<Spot>& all, double near) const
  {
    std::vector<Spot> out;
    std::vector<char> done(all.size(), 0);
    for (std::size_t i = 0; i < all.size(); i++)
    {
      if (done[i]) continue;
      std::vector<std::size_t> group;
      int sum = 0;
      for (std::size_t j = i; j < all.size(); j++)
      {
        if (done[j] || norm(_mesh.way(all[i].at, all[j].at)) > near || dot(all[i].normal, all[j].normal) < 0) continue;
        group.push_back(j);
        sum += all[j].charge;
      }
      if (sum == 0) { out.push_back(all[i]);  continue; }
      Spot one = all[i];
      Vec shift{0, 0, 0};
      double weight = 0;
      for (std::size_t j : group)
      {
        done[j] = 1;
        if (all[j].charge * sum < 0) continue;
        shift = shift + _mesh.way(all[i].at, all[j].at) * std::abs(all[j].charge);
        weight += std::abs(all[j].charge);
      }
      one.at = one.at + shift * (1 / weight);
      one.charge = sum;
      out.push_back(one);
    }
    return out;
  }

  std::vector<Spot> Field::spots(double near) const
  {
    std::vector<Spot> out;
    const auto phase = this->phase();
    std::vector<double> turns(_mesh.edges.size());
    for (std::size_t i = 0; i < turns.size(); i++) turns[i] = turn_along(_mesh.edges[i], phase, _p);
    for (int t = 0; t < static_cast<int>(_mesh.triangles.size()); t++)
    {
      const int c = charge_of(_mesh, t, turns, _p);
      if (!c) continue;
      // The point in the triangle at which psi is zero
      const auto& v = _mesh.triangles[t];
      double x[3], y[3];
      for (int k = 0; k < 3; k++)
      {
        double turn = 0;
        if (k) { const Edge& e = _mesh.edges[_mesh.sides[t][k == 1 ? 0 : 2]];  turn = _p * (e.a == v[0] ? e.turn : -e.turn); }
        x[k] = std::cos(turn) * _re[v[k]] - std::sin(turn) * _im[v[k]];
        y[k] = std::cos(turn) * _im[v[k]] + std::sin(turn) * _re[v[k]];
      }
      double part[3], sum = 0;
      const double sign = c > 0 ? 1 : -1;
      for (int k = 0; k < 3; k++) { const int a = (k + 1) % 3, b = (k + 2) % 3;  part[k] = std::max(0.0, sign * (x[a] * y[b] - x[b] * y[a]));  sum += part[k]; }
      if (!(sum > 0)) { part[0] = part[1] = part[2] = 1;  sum = 3; }
      const Vec at = _mesh.at[v[0]] + _mesh.way(_mesh.at[v[0]], _mesh.at[v[1]]) * (part[1] / sum) + _mesh.way(_mesh.at[v[0]], _mesh.at[v[2]]) * (part[2] / sum);
      const Vec up = unit(_mesh.normal[v[0]] + _mesh.normal[v[1]] + _mesh.normal[v[2]]);
      out.push_back({at, up, c, t});
    }
    if (near > 0 && out.size() < 400) out = gathered(out, near);
    if (_mesh.length > 0) for (Spot& s : out) { s.at.x -= _mesh.length * std::floor(s.at.x / _mesh.length);  s.at.y -= _mesh.height * std::floor(s.at.y / _mesh.height); }
    return out;
  }

  std::vector<float> Field::values(const std::string& name) const
  {
    std::vector<float> out(_re.size());
    if (name == "curvature") { if (_bend.empty()) _bend = _mesh.smooth_curvature();  std::copy(_bend.begin(), _bend.end(), out.begin());  return out; }
    if (name == "energy") { std::vector<double> d;  energy(&d);  std::copy(d.begin(), d.end(), out.begin());  return out; }
    for (std::size_t v = 0; v < out.size(); v++)
    {
      const double phase = std::atan2(_im[v], _re[v]);
      if (name == "angle") out[v] = static_cast<float>(phase < 0 ? phase + 2 * PI : phase);
      else if (name == "order") out[v] = static_cast<float>(std::hypot(_re[v], _im[v]));
      else if (name == "polarisers") { const double s = std::sin(2 * phase / _p);  out[v] = static_cast<float>(s * s * std::min(1.0, _re[v] * _re[v] + _im[v] * _im[v])); }
      else throw std::invalid_argument("There is no picture of " + name + ".");
    }
    return out;
  }

  std::map<std::string, double> Field::numbers() const
  {
    std::map<std::string, double> o;
    const Energy e = energy();
    int plus = 0, minus = 0;
    double bend[2] = {0, 0};
    if (_bend.empty() && !_mesh.flat) _bend = _mesh.smooth_curvature();
    for (const Spot& s : spots(together()))
    {
      (s.charge > 0 ? plus : minus) += std::abs(s.charge);
      if (!_mesh.flat) for (int v : _mesh.triangles[s.triangle]) bend[s.charge > 0 ? 0 : 1] += std::abs(s.charge) * _bend[v] / 3;
    }
    double order = 0, all = 0;
    for (int v = 0; v < _mesh.size(); v++) { order += _mesh.area[v] * std::hypot(_re[v], _im[v]);  all += _mesh.area[v]; }
    o["energy"] = e.all();
    o["stiff"] = e.stiff;
    o["core"] = e.core;
    o["contrast"] = e.contrast;
    o["plus"] = plus;
    o["minus"] = minus;
    o["order"] = order / all;
    // The mean curvature of the places of the defects
    if (plus && !_mesh.flat) o["bend_plus"] = bend[0] / plus;
    if (minus && !_mesh.flat) o["bend_minus"] = bend[1] / minus;
    return o;
  }
}
