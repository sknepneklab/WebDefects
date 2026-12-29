/* This file is part of WebDefects. Directions on the sites of a square lattice, at a temperature:

     E = -J sum over neighbours [ mix cos(phi_a - phi_b) + (1 - mix) cos(2 (phi_a - phi_b)) ]

   With mix = 1 this is the XY model. If phi stands for p times the angle theta, it is also the model with -J cos(p (theta_a - theta_b))
   for every p. The only difference is how phi is drawn, so p does not occur in this file. With mix < 1, phi is the angle itself, and
   half charges are possible. J, the distance between sites and Boltzmann's constant are 1. The unit of time is one sweep: each site
   had one chance to turn. */

#pragma once

#include "model.hpp"

namespace webdefects
{
  class Lattice : public Model
  {
  public:
    Lattice(int n, bool mixed, unsigned seed);

    void temperature(double t);
    void mix(double part);
    void clusters(bool yes) { _clusters = yes; }             // also turn clusters. Good for averages, but not a motion in time.

    void aligned(double angle) override;                     // phi
    void random() override;

    void insert(const Vec& plus, const Vec& minus, int charge = 1) override;
    void insert_single(const Vec&, int) override { throw std::invalid_argument("A periodic box has no wall that lets a defect out."); }
    void shift(const Vec& from, const Vec& to) override;
    void comb(const Vec& at, const Vec& direction, double radius) override;
    void stir(const Vec& at, double radius) override;
    Loop loop(const std::vector<int>& through) const override { return enclose(_mesh, through, folded(), 1); }

    void run(int sweeps) override;

    /** Averages over some sweeps, with clusters: energy per site, its square, the two parts of the stiffness (see stiffness()), the
        order |m|, and the number of defects of one sign per site */
    struct Average { double energy = 0, energy2 = 0, bend = 0, current2 = 0, order = 0, defects = 0; };
    Average measure(int sweeps);
    /** The helicity modulus: how much the free energy grows when phi is slowly turned across the box */
    static double stiffness(const Average& a, int n, double t) { return a.bend - a.current2 / (n * n * t); }

    /** The mean of cos(m (phi_a - phi_b)) for sites at distance 0, 1, 2, ... n / 2 along a row or a column */
    std::vector<double> correlation(int m) const;

    int side() const { return _n; }
    /** 2 for the mixed model, where the smallest charge is 1/2 */
    int fold() const { return _fold; }
    double energy() const;                                   // above the state in which all are aligned
    std::vector<double> phase() const override;
    std::vector<Spot> spots(double near = 0) const override;
    std::vector<float> values(const std::string& name) const override;
    std::map<std::string, double> numbers() const override;
    /** Bonds across which the direction turns by more than 90 degrees, as pieces of a line: x1, y1, x2, y2 */
    std::vector<float> strings() const;
    std::vector<double> state() const override;
    void state(const std::vector<double>& values) override;

  private:
    int _n, _fold;
    double _t = 0, _mix = 1;
    bool _clusters = false;
    std::vector<float> _c, _s;                               // cosine and sine of phi
    std::vector<float> _dice;
    std::vector<int> _stack;

    void sweep();
    void relax();                                            // the same without temperature
    void cluster();
    int charge(int square) const;
    double bond(int a, int b) const;                         // its energy, 0 if aligned
    std::vector<double> folded() const;                      // phi, or twice phi in the mixed model
    void turn(const std::vector<double>& by);
    int right(int v) const { return v % _n + 1 == _n ? v + 1 - _n : v + 1; }
    int up(int v) const { return v + _n >= _n * _n ? v + _n - _n * _n : v + _n; }
    int left(int v) const { return v % _n == 0 ? v + _n - 1 : v - 1; }
    int down(int v) const { return v < _n ? v + _n * _n - _n : v - _n; }
  };
}
