/* This file is part of WebDefects. What can be done to directions on a mesh, whichever model they belong to: put in defects,
   and count the charge inside a loop. phase is p times the angle at each vertex. */

#pragma once

#include "mesh.hpp"

namespace webdefects
{
  /** A defect. charge is a whole number, in units of 1/p, or of 1/2 for the mixed model on the lattice. */
  struct Spot
  {
    Vec at, normal;
    int charge;
    int triangle;
  };

  /** The turn from a to b, as seen from a, for p times the angle */
  inline double turn_along(const Edge& e, const std::vector<double>& phase, int p) { return wrap(phase[e.b] + p * e.turn - phase[e.a]); }
  /** The charge of a triangle, a whole number: how often p times the angle turns around it, with the curvature inside */
  int charge_of(const Mesh& mesh, int triangle, const std::vector<double>& turns, int p);

  int nearest_vertex(const Mesh& mesh, const Vec& place);
  int nearest_triangle(const Mesh& mesh, const Vec& place);
  Vec centre(const Mesh& mesh, int triangle);

  /** A smooth change of the phase that makes a charge in one triangle and takes it away from another one. to = -1 stands for the
      outside, behind the wall. jump: 2 pi times the charge. The phase does not change at vertices that are held. The result has the
      smallest possible energy. */
  std::vector<double> twist(const Mesh& mesh, const std::vector<char>& held, int from, int to, double jump);

  struct Loop
  {
    std::vector<int> path;       // vertices along the loop
    double turning = 0;          // of p times the angle along the loop, in full turns
    double bending = 0;          // the curvature inside, p times, in full turns
    int inside = 0;              // the sum of all charges inside
    int plus = 0, minus = 0;
    bool closed = false;         // whether it has an inside
    bool hole = false;           // whether there is a wall inside
  };
  /** A loop through some vertices. Consecutive ones are connected along the shortest way, and small loops on the way are cut off. */
  Loop enclose(const Mesh& mesh, const std::vector<int>& through, const std::vector<double>& phase, int p);
}
