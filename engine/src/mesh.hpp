/* This file is part of WebDefects. Surfaces made of triangles, and how a direction is carried from one point to the next.

   Every vertex has a frame of its own in the tangent plane, and a direction is an angle in this frame. The angles between the
   edges around a vertex are stretched so that they add up to 2 pi. Then the turn of a direction that is carried around a triangle
   is the curvature of this triangle, and all of them together add up to 2 pi times the Euler characteristic, exactly. This is the
   construction of Knoeppel, Crane, Pinkall and Schroeder, ACM Trans. Graph. 32, 59 (2013). */

#pragma once

#include <array>
#include <cmath>
#include <stdexcept>
#include <string>
#include <functional>
#include <vector>

namespace webdefects
{
  constexpr double PI = 3.14159265358979323846;

  struct Vec
  {
    double x = 0, y = 0, z = 0;
    Vec operator+(const Vec& o) const { return {x + o.x, y + o.y, z + o.z}; }
    Vec operator-(const Vec& o) const { return {x - o.x, y - o.y, z - o.z}; }
    Vec operator*(double f) const { return {f * x, f * y, f * z}; }
  };
  inline double dot(const Vec& a, const Vec& b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
  inline Vec cross(const Vec& a, const Vec& b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
  inline double norm(const Vec& a) { return std::sqrt(dot(a, a)); }
  inline Vec unit(const Vec& a) { const double l = norm(a);  return l > 0 ? a * (1 / l) : Vec{1, 0, 0}; }
  /** An angle between -pi and pi */
  inline double wrap(double a) { return a - 2 * PI * std::round(a / (2 * PI)); }

  using Triangle = std::array<int, 3>;

  struct Edge
  {
    int a, b;                    // from a to b
    double weight;               // half the sum of the cotangents of the angles opposite to it
    double turn;                 // an angle at b becomes angle + turn at a
    int left, right;             // the triangles at both sides, or -1
  };

  /** What the picture needs. In a periodic box, some vertices are drawn more than once. */
  struct Shown
  {
    std::vector<Vec> at, normal;
    std::vector<int> from;       // whose colour it has
    std::vector<Triangle> triangles;
  };

  class Mesh
  {
  public:
    // The surfaces. n * n is about the number of points, and the distance between neighbours is about 1.
    static Mesh box(int n);                                  // flat and periodic, made of equal triangles
    static Mesh square(int n);                               // flat and periodic, for the lattice model
    static Mesh disc(int n);
    static Mesh ring(int n, double hole);                    // hole: inner radius / outer radius
    static Mesh sphere(int n);
    static Mesh ellipsoid(int n, double aspect);             // height / width
    static Mesh torus(int n, double aspect);                 // radius of the ring / radius of the tube
    static Mesh bump(int n, double aspect);                  // height / width of a bell curve
    static Mesh cone(int n, double missing);                 // the part of the full angle that is cut out
    static Mesh pretzel(int n);                              // two holes

    int size() const { return static_cast<int>(at.size()); }
    /** The way from one place to another, the shortest one in a periodic box */
    Vec way(const Vec& a, const Vec& b) const
    {
      Vec d = b - a;
      if (length > 0) { d.x -= length * std::round(d.x / length);  d.y -= height * std::round(d.y / height); }
      return d;
    }
    /** A direction in space as an angle in the frame of a vertex, and back */
    double angle(int v, const Vec& d) const { return std::atan2(dot(d, second[v]), dot(d, first[v])); }
    Vec direction(int v, double angle) const { return first[v] * std::cos(angle) + second[v] * std::sin(angle); }
    /** Whether an edge belongs to the energy. The diagonals of a square lattice do not. */
    static bool counts(const Edge& e) { return std::abs(e.weight) > 1e-9; }

    double length = 0, height = 0;                           // of a periodic box, otherwise 0
    bool flat = false;
    bool squares = false;                                    // triangles 2 i and 2 i + 1 are the two halves of a square
    double extent = 1;                                       // a typical size: half the box, or a radius
    std::vector<Vec> at, normal, first, second;              // places, and the frame at each of them
    std::vector<Triangle> triangles;
    std::vector<double> area;                                // of a vertex: a third of the triangles around it
    std::vector<double> gauss;                               // Gaussian curvature at each vertex
    /** The same, but without the small differences between vertices with five, six and seven neighbours. For pictures. */
    std::vector<double> smooth_curvature() const;
    std::vector<Edge> edges;
    std::vector<std::array<int, 3>> sides;                   // the edge from each corner of a triangle to the next one
    std::vector<double> curvature;                           // of each triangle, as an angle
    std::vector<int> start, other, by;                       // the neighbours of vertex v are other[start[v]...start[v + 1]], along the edges by[...]
    std::vector<int> wall;                                   // 0: inside, 1: on the outer wall, 2: on the inner wall
    std::vector<double> along;                               // the direction of the wall
    std::vector<int> marks;                                  // vertices at which directions are drawn, the most important ones first
    std::vector<int> levels;                                 // how many of them are at least 8, 4, 2, 1 apart
    Shown shown;
    int euler = 0;

  private:
    void build(const std::function<Vec(const Vec&)>& reference = {});              // everything that follows from places and triangles
    void improve();                                          // turn edges until all angles are good
    void choose_marks(int columns = 0, bool square = false);
    double total_area() const;
    /** A surface of revolution. rings: radius and height; the first and the last one can be points on the axis. */
    static Mesh turned(const std::vector<std::array<double, 2>>& rings, bool closed);
    /** Points at equal distances of about gap along a curve given by f(t), t from 0 to 1 */
    template <typename F> static std::vector<std::array<double, 2>> equal(F f, double gap, bool closed);
    template <typename F> static Mesh profile(int n, F f, bool closed, double gap = 0.9);
  };
}
