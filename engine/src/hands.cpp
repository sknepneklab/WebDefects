/* This file is part of WebDefects. */

#include "hands.hpp"

#include <algorithm>
#include <queue>

namespace webdefects
{
  int charge_of(const Mesh& mesh, int triangle, const std::vector<double>& turns, int p)
  {
    double sum = p * mesh.curvature[triangle];
    for (int k = 0; k < 3; k++)
    {
      const int e = mesh.sides[triangle][k];
      sum += mesh.edges[e].a == mesh.triangles[triangle][k] ? turns[e] : -turns[e];
    }
    return static_cast<int>(std::lround(sum / (2 * PI)));
  }

  int nearest_vertex(const Mesh& mesh, const Vec& place)
  {
    int best = 0;
    double least = 1e300;
    for (int v = 0; v < mesh.size(); v++) { const Vec d = mesh.way(place, mesh.at[v]);  if (const double r = dot(d, d); r < least) { least = r;  best = v; } }
    return best;
  }

  int nearest_triangle(const Mesh& mesh, const Vec& place)
  {
    int best = 0;
    double least = 1e300;
    for (int t = 0; t < static_cast<int>(mesh.triangles.size()); t++)
    {
      const auto& c = mesh.triangles[t];
      const Vec a = mesh.way(place, mesh.at[c[0]]), d = (a + mesh.way(place, mesh.at[c[1]]) + mesh.way(place, mesh.at[c[2]])) * (1.0 / 3);
      if (const double r = dot(d, d); r < least) { least = r;  best = t; }
    }
    return best;
  }

  Vec centre(const Mesh& mesh, int triangle)
  {
    const auto& c = mesh.triangles[triangle];
    const Vec& a = mesh.at[c[0]];
    return a + (mesh.way(a, mesh.at[c[1]]) + mesh.way(a, mesh.at[c[2]])) * (1.0 / 3);
  }

  std::vector<double> twist(const Mesh& mesh, const std::vector<char>& held, int from, int to, double jump)
  {
    const int f = static_cast<int>(mesh.triangles.size()), n = mesh.size();
    if (from < 0 || from >= f || to >= f) throw std::invalid_argument("There is no such place.");
    if (from == to) throw std::invalid_argument("Two defects of a pair cannot be at the same place.");
    std::vector<Vec> middle(f);
    for (int t = 0; t < f; t++) middle[t] = centre(mesh, t);

    // The shortest way through the triangles. The phase jumps across the edges on this way.
    std::vector<double> far(f, 1e300);
    std::vector<int> came(f, -1);
    using Next = std::pair<double, int>;
    std::priority_queue<Next, std::vector<Next>, std::greater<>> open;
    far[from] = 0;
    open.push({0, from});
    int last = -1, door = -1;
    while (!open.empty())
    {
      const auto [d, t] = open.top();
      open.pop();
      if (d > far[t]) continue;
      if (t == to) { last = t;  break; }
      for (int e : mesh.sides[t])
      {
        const Edge& edge = mesh.edges[e];
        const int s = edge.left == t ? edge.right : edge.left;
        if (s < 0) { if (to < 0 && !held[edge.a]) { last = t;  door = e; }  continue; }
        const double there = d + norm(mesh.way(middle[t], middle[s]));
        if (there < far[s]) { far[s] = there;  came[s] = e;  open.push({there, s}); }
      }
      if (last >= 0) break;
    }
    if (last < 0) throw std::invalid_argument(to < 0 ? "A single defect needs a wall that lets the other one out." : "There is no way between these places.");
    std::vector<double> across(mesh.edges.size(), 0);
    if (door >= 0) across[door] += mesh.edges[door].left == last ? jump : -jump;
    for (int t = last; t != from;)
    {
      const Edge& edge = mesh.edges[came[t]];
      const int s = edge.left == t ? edge.right : edge.left;
      across[came[t]] += edge.left == s ? jump : -jump;
      t = s;
    }

    // The smoothest phase with these jumps: conjugate gradients
    std::vector<double> x(n, 0), r(n, 0), d(n, 0), q(n, 0), all(n, 0);
    for (std::size_t i = 0; i < mesh.edges.size(); i++)
    {
      const Edge& e = mesh.edges[i];
      r[e.a] += e.weight * across[i];
      r[e.b] -= e.weight * across[i];
      all[e.a] += e.weight;
      all[e.b] += e.weight;
    }
    double size = 0, first = 0;
    for (int v = 0; v < n; v++) { if (held[v]) r[v] = 0;  d[v] = r[v] / all[v];  size += r[v] * d[v]; }
    first = size;
    for (int round = 0; round < 5000 && size > 1e-16 * first; round++)
    {
      std::fill(q.begin(), q.end(), 0);
      for (const Edge& e : mesh.edges) { const double g = e.weight * (d[e.a] - d[e.b]);  q[e.a] += g;  q[e.b] -= g; }
      double slope = 0;
      for (int v = 0; v < n; v++) { if (held[v]) q[v] = 0;  slope += d[v] * q[v]; }
      const double step = size / slope;
      double next = 0;
      for (int v = 0; v < n; v++) { x[v] += step * d[v];  r[v] -= step * q[v];  next += r[v] * r[v] / all[v]; }
      const double keep = next / size;
      size = next;
      for (int v = 0; v < n; v++) d[v] = r[v] / all[v] + keep * d[v];
    }
    return x;
  }

  namespace
  {
    /** The shortest way along edges, without the first vertex */
    std::vector<int> connect(const Mesh& mesh, int from, int to)
    {
      std::vector<double> far(mesh.size(), 1e300);
      std::vector<int> came(mesh.size(), -1);
      using Next = std::pair<double, int>;
      std::priority_queue<Next, std::vector<Next>, std::greater<>> open;
      far[from] = 0;
      const auto rest = [&](int v) { return norm(mesh.way(mesh.at[v], mesh.at[to])); };
      open.push({rest(from), from});
      while (!open.empty())
      {
        const int v = open.top().second;
        const double d = open.top().first;
        open.pop();
        if (v == to) break;
        if (d > far[v] + rest(v) + 1e-9) continue;
        for (int k = mesh.start[v]; k < mesh.start[v + 1]; k++)
        {
          if (!Mesh::counts(mesh.edges[mesh.by[k]])) continue;
          const int w = mesh.other[k];
          const double there = far[v] + norm(mesh.way(mesh.at[v], mesh.at[w]));
          if (there < far[w]) { far[w] = there;  came[w] = v;  open.push({there + rest(w), w}); }
        }
      }
      std::vector<int> way;
      for (int v = to; v != from; v = came[v]) { if (v < 0) throw std::invalid_argument("There is no way between these places.");  way.push_back(v); }
      std::reverse(way.begin(), way.end());
      return way;
    }
  }

  Loop enclose(const Mesh& mesh, const std::vector<int>& through, const std::vector<double>& phase, int p)
  {
    Loop loop;
    if (through.size() < 3) throw std::invalid_argument("This loop is too small.");
    // All vertices on the way. When it comes back to a place where it has been, the part in between is cut off, unless it is the longer one.
    std::vector<int> path;
    for (std::size_t i = 0; i < through.size(); i++)
    {
      const int a = through[i], b = through[(i + 1) % through.size()];
      if (a == b) continue;
      for (int v : connect(mesh, a, b)) path.push_back(v);
    }
    for (bool again = true; again;)
    {
      again = false;
      std::vector<int> seen(mesh.size(), -1);
      for (int i = 0; i < static_cast<int>(path.size()); i++)
      {
        const int before = seen[path[i]];
        if (before < 0) { seen[path[i]] = i;  continue; }
        const int part = i - before, all = static_cast<int>(path.size());
        if (part <= all - part) path.erase(path.begin() + before, path.begin() + i);
        else path = std::vector<int>(path.begin() + before, path.begin() + i);
        again = true;
        break;
      }
    }
    if (path.size() < 3) throw std::invalid_argument("This loop is too small.");
    loop.path = path;

    // Along the loop
    std::vector<char> border(mesh.edges.size(), 0);
    std::vector<int> sides[2];
    double sum = 0;
    for (std::size_t i = 0; i < path.size(); i++)
    {
      const int a = path[i], b = path[(i + 1) % path.size()];
      int e = -1;
      for (int k = mesh.start[a]; k < mesh.start[a + 1]; k++) if (mesh.other[k] == b) e = mesh.by[k];
      const Edge& edge = mesh.edges[e];
      const bool ahead = edge.a == a;
      sum += ahead ? turn_along(edge, phase, p) : -turn_along(edge, phase, p);
      border[e] = 1;
      const int left = ahead ? edge.left : edge.right, right = ahead ? edge.right : edge.left;
      if (left >= 0) sides[0].push_back(left);
      if (right >= 0) sides[1].push_back(right);
    }
    loop.turning = sum / (2 * PI);

    // What is at both sides of it. The smaller one is the inside.
    std::vector<char> mark(mesh.triangles.size(), 0);
    double area[2] = {0, 0};
    bool walls[2] = {false, false}, same = false;
    for (int side = 0; side < 2; side++)
    {
      std::vector<int> todo = sides[side];
      for (int t : todo) { if (mark[t] && mark[t] != side + 1) same = true;  mark[t] = static_cast<char>(side + 1); }
      while (!todo.empty())
      {
        const int t = todo.back();
        todo.pop_back();
        for (int k = 0; k < 3; k++)
        {
          const int e = mesh.sides[t][k];
          if (border[e]) continue;
          const Edge& edge = mesh.edges[e];
          const int s = edge.left == t ? edge.right : edge.left;
          if (s < 0) { walls[side] = true;  continue; }
          if (mark[s] == side + 1) continue;
          if (mark[s]) { same = true;  continue; }
          mark[s] = static_cast<char>(side + 1);
          todo.push_back(s);
        }
      }
    }
    if (same) return loop;                                   // it goes around the whole surface
    for (std::size_t t = 0; t < mesh.triangles.size(); t++) if (mark[t]) { const auto& c = mesh.triangles[t];  area[mark[t] - 1] += norm(cross(mesh.way(mesh.at[c[0]], mesh.at[c[1]]), mesh.way(mesh.at[c[0]], mesh.at[c[2]]))); }
    const int in = walls[0] != walls[1] ? (walls[0] ? 1 : 0) : area[0] <= area[1] ? 0 : 1;
    loop.closed = true;
    loop.hole = walls[in];
    std::vector<double> turns(mesh.edges.size());
    for (std::size_t i = 0; i < turns.size(); i++) turns[i] = turn_along(mesh.edges[i], phase, p);
    for (std::size_t t = 0; t < mesh.triangles.size(); t++)
    {
      if (mark[t] != in + 1) continue;
      loop.bending += p * mesh.curvature[t] / (2 * PI);
      int c = charge_of(mesh, static_cast<int>(t), turns, p);
      if (mesh.squares) { if (t & 1) continue;  c += charge_of(mesh, static_cast<int>(t) + 1, turns, p); }
      loop.inside += c;
      if (c > 0) loop.plus += c;
      else loop.minus -= c;
    }
    if (in == 1) loop.turning = -loop.turning;               // the inside should be at the left
    return loop;
  }
}
