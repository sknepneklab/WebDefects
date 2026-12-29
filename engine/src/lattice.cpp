/* This file is part of WebDefects. */

#include "lattice.hpp"

#include <algorithm>

namespace webdefects
{
  Lattice::Lattice(int n, bool mixed, unsigned seed) : Model(Mesh::square(n), seed), _n(n), _fold(mixed ? 2 : 1)
  {
    _c.assign(n * n, 1);
    _s.assign(n * n, 0);
    _dice.assign(n, 0);
  }

  void Lattice::temperature(double t)
  {
    if (!(t >= 0 && t <= 100)) throw std::invalid_argument("The temperature has to be between 0 and 100.");
    _t = t;
  }

  void Lattice::mix(double part)
  {
    if (!(part >= 0 && part <= 1)) throw std::invalid_argument("The part of the polar term has to be between 0 and 1.");
    if (part != 1 && _fold != 2) throw std::invalid_argument("This lattice has only one term.");
    _mix = part;
  }

  // --------------------------------------------------------------------------------------------------------------- how it begins

  void Lattice::aligned(double angle)
  {
    std::fill(_c.begin(), _c.end(), static_cast<float>(std::cos(angle)));
    std::fill(_s.begin(), _s.end(), static_cast<float>(std::sin(angle)));
  }

  void Lattice::random()
  {
    for (std::size_t v = 0; v < _c.size(); v++) { const double a = 2 * PI * _random.uniform();  _c[v] = static_cast<float>(std::cos(a));  _s[v] = static_cast<float>(std::sin(a)); }
  }

  std::vector<double> Lattice::state() const
  {
    std::vector<double> out(_c.begin(), _c.end());
    out.insert(out.end(), _s.begin(), _s.end());
    return out;
  }

  void Lattice::state(const std::vector<double>& values)
  {
    const std::size_t n = _c.size();
    if (values.size() != 2 * n) throw std::invalid_argument("These directions do not belong to this lattice.");
    for (std::size_t v = 0; v < n; v++) if (!(std::abs(std::hypot(values[v], values[n + v]) - 1) < 1e-3)) throw std::invalid_argument("These directions have values that are not possible.");
    for (std::size_t v = 0; v < n; v++) { _c[v] = static_cast<float>(values[v]);  _s[v] = static_cast<float>(values[n + v]); }
  }

  // -------------------------------------------------------------------------------------------------------------- changes by hand

  void Lattice::turn(const std::vector<double>& by)
  {
    for (std::size_t v = 0; v < _c.size(); v++)
    {
      const double a = std::atan2(_s[v], _c[v]) + by[v];
      _c[v] = static_cast<float>(std::cos(a));
      _s[v] = static_cast<float>(std::sin(a));
    }
  }

  void Lattice::insert(const Vec& plus, const Vec& minus, int charge)
  {
    const int a = nearest_triangle(_mesh, plus), b = nearest_triangle(_mesh, minus);
    if (a / 2 == b / 2) throw std::invalid_argument("Two defects of a pair cannot be at the same place.");
    turn(twist(_mesh, std::vector<char>(_c.size(), 0), a, b, 2 * PI * charge / _fold));
  }

  void Lattice::shift(const Vec& from, const Vec& to)
  {
    const Spot* best = nullptr;
    double least = 36;
    const auto all = spots();
    for (const Spot& s : all) { const Vec d = _mesh.way(from, s.at);  if (const double r = dot(d, d); r < least) { least = r;  best = &s; } }
    if (!best) throw std::invalid_argument("There is no defect at this place.");
    const int there = nearest_triangle(_mesh, to);
    if (there / 2 != best->triangle / 2) turn(twist(_mesh, std::vector<char>(_c.size(), 0), there, best->triangle, 2 * PI * best->charge / _fold));
  }

  void Lattice::comb(const Vec& at, const Vec& direction, double radius)
  {
    if (!(radius > 0) || !(norm(direction) > 0)) throw std::invalid_argument("The comb needs a radius and a direction.");
    const Vec d = unit(direction);
    for (int v = 0; v < _mesh.size(); v++)
    {
      const double r = norm(_mesh.way(at, _mesh.at[v])) / radius;
      if (r >= 1) continue;
      const double part = 0.6 * (1 - r * r), x = (1 - part) * _c[v] + part * d.x, y = (1 - part) * _s[v] + part * d.y, l = std::hypot(x, y);
      if (l < 1e-6) continue;
      _c[v] = static_cast<float>(x / l);
      _s[v] = static_cast<float>(y / l);
    }
  }

  void Lattice::stir(const Vec& at, double radius)
  {
    if (!(radius > 0)) throw std::invalid_argument("This needs a radius.");
    for (int v = 0; v < _mesh.size(); v++) if (norm(_mesh.way(at, _mesh.at[v])) < radius)
    {
      const double a = 2 * PI * _random.uniform();
      _c[v] = static_cast<float>(std::cos(a));
      _s[v] = static_cast<float>(std::sin(a));
    }
  }

  // ------------------------------------------------------------------------------------------------------------------- the motion

  void Lattice::run(int sweeps)
  {
    for (int i = 0; i < sweeps; i++)
    {
      if (_t > 0) sweep();
      else relax();
      if (_clusters && _t > 0) cluster();
    }
    _time += sweeps;
    _steps += sweeps;
  }

  /** The rule of Metropolis et al. First all black sites, then all white ones: sites of one colour do not feel each other. A site tries to
      turn by an angle delta with tan(delta / 2) even between -w and w, so that a turn and the turn back are equally likely. */
  void Lattice::sweep()
  {
    const float w = static_cast<float>(std::min(1.2, 1.1 * std::sqrt(_t))), over = static_cast<float>(1 / _t), one = static_cast<float>(_mix), two = static_cast<float>(1 - _mix);
    for (int colour = 0; colour < 2; colour++) for (int j = 0; j < _n; j++)
    {
      _random.even(_dice);
      float* const c = &_c[j * _n];
      float* const s = &_s[j * _n];
      const float* const cu = &_c[(j + 1 == _n ? 0 : j + 1) * _n], * const su = &_s[(j + 1 == _n ? 0 : j + 1) * _n];
      const float* const cd = &_c[(j == 0 ? _n - 1 : j - 1) * _n], * const sd = &_s[(j == 0 ? _n - 1 : j - 1) * _n];
      for (int i = (j + colour) & 1; i < _n; i += 2)
      {
        const int r = i + 1 == _n ? 0 : i + 1, l = i == 0 ? _n - 1 : i - 1;
        const float x = c[i], y = s[i], t = w * (2 * _dice[i & ~1] - 1), k = 1 / (1 + t * t), a = (1 - t * t) * k, b = 2 * t * k;
        float u = x * a - y * b, v = x * b + y * a;
        const float hx = c[r] + c[l] + cu[i] + cd[i], hy = s[r] + s[l] + su[i] + sd[i];
        float change = one * ((x - u) * hx + (y - v) * hy);
        if (two != 0)
        {
          // cos 2 phi = 2 c^2 - 1 and sin 2 phi = 2 s c
          const float gx = 2 * (c[r] * c[r] + c[l] * c[l] + cu[i] * cu[i] + cd[i] * cd[i]) - 4, gy = 2 * (c[r] * s[r] + c[l] * s[l] + cu[i] * su[i] + cd[i] * sd[i]);
          change += two * (2 * (x * x - u * u) * gx + 2 * (x * y - u * v) * gy);
        }
        if (change > 0 && _dice[i | 1] >= std::exp(-change * over)) continue;
        const float back = 1.5f - 0.5f * (u * u + v * v);    // keeps the length at 1
        c[i] = u * back;
        s[i] = v * back;
      }
      if (two == 0 || one == 0) continue;
      // With both energies, a second try for each site: to turn around. Small turns alone would take ages, because for them the energy of
      // the axes is in the way.
      _random.even(_dice);
      for (int i = (j + colour) & 1; i < _n; i += 2)
      {
        const int r = i + 1 == _n ? 0 : i + 1, l = i == 0 ? _n - 1 : i - 1;
        const float change = 2 * one * (c[i] * (c[r] + c[l] + cu[i] + cd[i]) + s[i] * (s[r] + s[l] + su[i] + sd[i]));
        if (change > 0 && _dice[i] >= std::exp(-change * over)) continue;
        c[i] = -c[i];
        s[i] = -s[i];
      }
    }
  }

  /** At T = 0 each site turns downhill, by a step of Newton's method, and never uphill. With both energies it can also turn around. */
  void Lattice::relax()
  {
    const double one = _mix, two = 1 - _mix;
    for (int colour = 0; colour < 2; colour++) for (int j = 0; j < _n; j++) for (int i = (j + colour) & 1; i < _n; i += 2)
    {
      const int v = j * _n + i, near[4] = {right(v), left(v), up(v), down(v)};
      double hx = 0, hy = 0, gx = 0, gy = 0;
      for (int o : near) { const double c = _c[o], s = _s[o];  hx += c;  hy += s;  gx += c * c - s * s;  gy += 2 * c * s; }
      double c = _c[v], s = _s[v];
      if (two != 0 && one * (c * hx + s * hy) < 0) { c = -c;  s = -s;  _c[v] = -_c[v];  _s[v] = -_s[v]; }       // turned around it is better
      if (two == 0)
      {
        const double l = std::hypot(hx, hy);
        if (l > 1e-6) { _c[v] = static_cast<float>(hx / l);  _s[v] = static_cast<float>(hy / l); }
        continue;
      }
      const auto value = [&](double x, double y) { return -one * (x * hx + y * hy) - two * ((x * x - y * y) * gx + 2 * x * y * gy); };
      const double slope = one * (s * hx - c * hy) + 2 * two * (2 * s * c * gx - (c * c - s * s) * gy);
      const double curve = one * (c * hx + s * hy) + 4 * two * ((c * c - s * s) * gx + 2 * s * c * gy), before = value(c, s);
      double step = std::clamp(curve > 0.2 ? -slope / curve : -slope, -0.5, 0.5);
      for (int k = 0; k < 6; k++, step *= 0.5)
      {
        const double a = std::cos(step), b = std::sin(step), x = c * a - s * b, y = s * a + c * b;
        if (value(x, y) > before) continue;
        _c[v] = static_cast<float>(x);
        _s[v] = static_cast<float>(y);
        break;
      }
    }
  }

  double Lattice::bond(int a, int b) const
  {
    const double c = static_cast<double>(_c[a]) * _c[b] + static_cast<double>(_s[a]) * _s[b];
    return _mix * (1 - c) + (1 - _mix) * (2 - 2 * c * c);
  }

  /** Clusters as in U. Wolff, Phys. Rev. Lett. 62, 361 (1989). Their number has to be fixed: to stop when enough sites were turned
      would prefer states with large clusters, and make the stiffness wrong by half a per cent. */
  void Lattice::cluster()
  {
    const int all = _n * _n;
    std::vector<char> done(all);
    for (int number = 0; number < 4; number++)
    {
      const double axis = 2 * PI * _random.uniform();
      const float a = static_cast<float>(std::cos(axis)), b = static_cast<float>(std::sin(axis));
      std::fill(done.begin(), done.end(), 0);
      // The mirror: phi becomes axis - phi
      const auto mirror = [&](int v) { const float c = a * _c[v] + b * _s[v];  _s[v] = b * _c[v] - a * _s[v];  _c[v] = c;  done[v] = 1;  _stack.push_back(v); };
      mirror(static_cast<int>(_random.uniform() * all) % all);
      while (!_stack.empty())
      {
        const int v = _stack.back();
        _stack.pop_back();
        for (int o : {right(v), left(v), up(v), down(v)})
        {
          if (done[o]) continue;
          // The energy of this bond now, and before the mirror
          const double c1 = static_cast<double>(_c[v]) * _c[o] + static_cast<double>(_s[v]) * _s[o];
          const float x = a * _c[v] + b * _s[v], y = b * _c[v] - a * _s[v];
          const double c0 = static_cast<double>(x) * _c[o] + static_cast<double>(y) * _s[o];
          const double more = _mix * (c0 - c1) + (1 - _mix) * 2 * (c0 * c0 - c1 * c1);
          if (more > 0 && _random.uniform() < 1 - std::exp(-more / _t)) mirror(o);
        }
      }
    }
  }

  Lattice::Average Lattice::measure(int sweeps)
  {
    Average mean;
    const bool before = _clusters;
    _clusters = true;
    const double n = _n * _n;
    for (int i = 0; i < sweeps; i++)
    {
      run(1);
      double e = 0, bend = 0, jx = 0, jy = 0, mx = 0, my = 0;
      for (int v = 0; v < _n * _n; v++)
      {
        const double x = _c[v], y = _s[v];
        mx += x;
        my += y;
        for (int side = 0; side < 2; side++)
        {
          const int o = side ? up(v) : right(v);
          const double c = x * _c[o] + y * _s[o], s = x * _s[o] - y * _c[o];
          e -= _mix * c + (1 - _mix) * (2 * c * c - 1);
          bend += _mix * c + 4 * (1 - _mix) * (2 * c * c - 1);
          (side ? jy : jx) += _mix * s + 4 * (1 - _mix) * s * c;
        }
      }
      mean.energy += e / n;
      mean.energy2 += e / n * (e / n);
      mean.bend += 0.5 * bend / n;
      mean.current2 += 0.5 * (jx * jx + jy * jy);
      mean.order += std::hypot(mx, my) / n;
      int plus = 0;
      for (int v = 0; v < _n * _n; v++) plus += std::max(0, charge(v));
      mean.defects += plus / n;
    }
    for (double* x : {&mean.energy, &mean.energy2, &mean.bend, &mean.current2, &mean.order, &mean.defects}) *x /= sweeps;
    _clusters = before;
    return mean;
  }

  std::vector<double> Lattice::correlation(int m) const
  {
    if (m != 1 && m != 2) throw std::invalid_argument("There is no such correlation.");
    std::vector<float> c(_c), s(_s);
    if (m == 2) for (std::size_t v = 0; v < c.size(); v++) { c[v] = _c[v] * _c[v] - _s[v] * _s[v];  s[v] = 2 * _c[v] * _s[v]; }
    std::vector<double> out(_n / 2 + 1, 0);
    for (int r = 0; r <= _n / 2; r++)
    {
      double sum = 0;
      for (int j = 0; j < _n; j++) for (int i = 0; i < _n; i++)
      {
        const int v = j * _n + i, a = j * _n + (i + r) % _n, b = ((j + r) % _n) * _n + i;
        sum += static_cast<double>(c[v] * (c[a] + c[b]) + s[v] * (s[a] + s[b]));
      }
      out[r] = sum / (2.0 * _n * _n);
    }
    return out;
  }

  // ------------------------------------------------------------------------------------------------------------- what there is to see

  double Lattice::energy() const
  {
    double e = 0;
    for (int v = 0; v < _n * _n; v++) e += bond(v, right(v)) + bond(v, up(v));
    return e;
  }

  std::vector<double> Lattice::phase() const
  {
    std::vector<double> out(_c.size());
    for (std::size_t v = 0; v < out.size(); v++) out[v] = std::atan2(_s[v], _c[v]);
    return out;
  }

  std::vector<double> Lattice::folded() const
  {
    auto out = phase();
    if (_fold == 2) for (double& a : out) a = wrap(2 * a);
    return out;
  }

  /** The charge of the square above and to the right of a site: how often the shortest way from corner to corner crosses the direction
      -x, in one sense or the other. This is the same as the sum of the four turns, without any arctangent. */
  int Lattice::charge(int v) const
  {
    const int r = right(v), at[4] = {v, r, up(r), up(v)};
    float x[4], y[4];
    for (int k = 0; k < 4; k++)
    {
      const float c = _c[at[k]], s = _s[at[k]];
      x[k] = _fold == 2 ? c * c - s * s : c;
      y[k] = _fold == 2 ? 2 * c * s : s;
    }
    int sum = 0;
    for (int k = 0; k < 4; k++)
    {
      const int o = (k + 1) & 3;
      if ((y[k] >= 0) == (y[o] >= 0)) continue;
      const float turn = x[k] * y[o] - y[k] * x[o];
      if (y[k] >= 0 ? turn > 0 : turn < 0) sum += y[k] >= 0 ? 1 : -1;
    }
    return sum;
  }

  std::vector<Spot> Lattice::spots(double) const
  {
    std::vector<Spot> out;
    for (int v = 0; v < _n * _n; v++)
    {
      const int c = charge(v);
      if (c) out.push_back({{std::fmod(v % _n + 1.0, _n), std::fmod(v / _n + 1.0, _n), 0}, {0, 0, 1}, c, 2 * v});
    }
    return out;
  }

  std::vector<float> Lattice::strings() const
  {
    std::vector<float> out;
    for (int v = 0; v < _n * _n; v++)
    {
      const float x = static_cast<float>(v % _n), y = static_cast<float>(v / _n);
      const int r = right(v), u = up(v);
      if (_c[v] * _c[r] + _s[v] * _s[r] < 0) out.insert(out.end(), {x + 1, y, x + 1, y + 1});
      if (_c[v] * _c[u] + _s[v] * _s[u] < 0) out.insert(out.end(), {x, y + 1, x + 1, y + 1});
    }
    return out;
  }

  std::vector<float> Lattice::values(const std::string& name) const
  {
    std::vector<float> out(_c.size());
    for (int v = 0; v < _n * _n; v++)
    {
      const int near[4] = {right(v), left(v), up(v), down(v)};
      if (name == "angle") { const double a = std::atan2(_s[v], _c[v]);  out[v] = static_cast<float>(a < 0 ? a + 2 * PI : a); }
      else if (name == "energy") { double e = 0;  for (int o : near) e += 0.5 * bond(v, o);  out[v] = static_cast<float>(e); }
      else if (name == "order") { double x = _c[v], y = _s[v];  for (int o : near) { x += _c[o];  y += _s[o]; }  out[v] = static_cast<float>(std::hypot(x, y) / 5); }
      else if (name == "curvature") out[v] = 0;
      else throw std::invalid_argument("There is no picture of " + name + ".");
    }
    return out;
  }

  std::map<std::string, double> Lattice::numbers() const
  {
    std::map<std::string, double> o;
    int plus = 0, minus = 0;
    for (const Spot& s : spots()) { if (s.charge > 0) plus += s.charge; else minus -= s.charge; }
    double x = 0, y = 0;
    for (std::size_t v = 0; v < _c.size(); v++) { x += _c[v];  y += _s[v]; }
    o["energy"] = energy();
    o["plus"] = plus;
    o["minus"] = minus;
    o["order"] = std::hypot(x, y) / static_cast<double>(_c.size());
    if (_fold == 2)
    {
      double a = 0, b = 0;
      for (std::size_t v = 0; v < _c.size(); v++) { a += _c[v] * _c[v] - _s[v] * _s[v];  b += 2 * _c[v] * _s[v]; }
      o["nematic"] = std::hypot(a, b) / static_cast<double>(_c.size());
      o["strings"] = static_cast<double>(strings().size() / 4);
    }
    return o;
  }
}
