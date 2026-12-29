/* This file is part of WebDefects. What both models have in common: directions at the vertices of a mesh, and what can be done with
   them. */

#pragma once

#include "hands.hpp"
#include "random.hpp"

#include <map>
#include <string>

namespace webdefects
{
  class Model
  {
  public:
    explicit Model(Mesh mesh, unsigned seed) : _mesh(std::move(mesh)), _random(seed) {}
    virtual ~Model() = default;

    const Mesh& mesh() const { return _mesh; }
    double time() const { return _time; }
    long steps() const { return _steps; }
    void clock(double time, long steps) { _time = time;  _steps = steps; }
    void seed(unsigned seed) { _random.start(seed); }

    // How it begins
    virtual void aligned(double angle) = 0;
    virtual void random() = 0;

    // Changes by hand. Places are points in space on the surface. charge is in units of the smallest possible charge.
    virtual void insert(const Vec& plus, const Vec& minus, int charge) = 0;
    virtual void insert_single(const Vec& at, int charge) = 0;                       // the other one stays outside
    virtual void shift(const Vec& from, const Vec& to) = 0;                          // take the nearest defect somewhere else
    virtual void comb(const Vec& at, const Vec& direction, double radius) = 0;
    virtual void stir(const Vec& at, double radius) = 0;
    virtual Loop loop(const std::vector<int>& through) const = 0;

    virtual void run(int steps) = 0;

    // What there is to see
    virtual std::vector<double> phase() const = 0;                                   // p times the angle, at each vertex
    virtual std::vector<Spot> spots(double near) const = 0;                          // those that are closer than this count as one
    virtual double together() const { return 0; }                                    // how close that is for a picture
    virtual std::vector<float> values(const std::string& name) const = 0;
    virtual std::map<std::string, double> numbers() const = 0;

    // Everything, to save it: two numbers for each vertex
    virtual std::vector<double> state() const = 0;
    virtual void state(const std::vector<double>& values) = 0;

  protected:
    Mesh _mesh;
    Random _random;
    double _time = 0;
    long _steps = 0;
  };
}
