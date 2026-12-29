/* This file is part of WebDefects. An order parameter psi = S exp(i p theta) on a surface, which relaxes towards lower energy:

     F = K / (2 p^2) sum w_ab |psi_a - exp(i p rho_ab) psi_b|^2  +  K / (4 p^2 xi^2) sum A_a (1 - |psi_a|^2)^2  +  contrast term
     d psi_a / dt = -(1 / A_a) dF' / d psi_a*,   where F' = F p^2 / K

   Units: the distance between neighbours, the stiffness K and the friction of a turn are 1. Where S = 1, the first term is
   K / 2 |grad theta|^2 for every p.

   The contrast term makes bend and splay cost different energies, K (1 + contrast) and K (1 - contrast). It is only possible for
   p = 1 and 2, and takes a term of higher order: of third order in psi for p = 2 and of fourth order for p = 1. */

#pragma once

#include "model.hpp"

namespace webdefects
{
  enum class Hold { free, along, across };                   // what a wall does to the directions

  class Field : public Model
  {
  public:
    Field(Mesh mesh, int p, unsigned seed);

    void core(double xi);                                    // the size of the middle of a defect
    void contrast(double kappa);
    void walls(Hold outer, Hold inner);

    // How it begins
    void aligned(double angle) override;
    void random() override;
    void one(int charge, double turn);                       // around the axis. turn = 0: directions point outwards, for charge p

    void insert(const Vec& plus, const Vec& minus, int charge = 1) override;
    void insert_single(const Vec& at, int charge = 1) override;
    void shift(const Vec& from, const Vec& to) override;
    void comb(const Vec& at, const Vec& direction, double radius) override;
    void stir(const Vec& at, double radius) override;
    void shake(double amount);
    Loop loop(const std::vector<int>& through) const override { return enclose(_mesh, through, phase(), _p); }

    void run(int steps) override;
    double step_length() const { return _dt; }

    int symmetry() const { return _p; }
    const std::vector<double>& re() const { return _re; }
    const std::vector<double>& im() const { return _im; }
    std::vector<double> phase() const override;

    struct Energy { double stiff = 0, core = 0, contrast = 0;  double all() const { return stiff + core + contrast; } };
    Energy energy() const { return energy(nullptr); }
    std::vector<Spot> spots(double near = 0) const override;
    double together() const override { return 1.6 * _xi; }
    std::vector<float> values(const std::string& name) const override;
    std::map<std::string, double> numbers() const override;
    std::vector<double> state() const override;
    void state(const std::vector<double>& values) override;

  private:
    std::vector<Spot> gathered(const std::vector<Spot>& all, double near) const;
    /** A triangle for the contrast term: where its corners are, and the way into its own frame */
    struct Piece { int v[3];  double gx[3], gy[3], c[3], s[3], area; };

    int _p;
    mutable std::vector<double> _bend;                       // the curvature for pictures
    double _xi = 1.5, _kappa = 0, _dt = 0.1;
    Hold _outer = Hold::free, _inner = Hold::free;
    std::vector<double> _re, _im, _new_re, _new_im;
    std::vector<char> _held;
    std::vector<double> _weight, _cos, _sin, _all;           // for each neighbour, and their sum at each vertex
    std::vector<Piece> _pieces;

    void hold();
    void set_step();
    Energy energy(std::vector<double>* density) const;
    void add_contrast(std::vector<double>& fx, std::vector<double>& fy) const;
    double contrast_of(const Piece& t) const;
    void turn(const std::vector<double>& by, const std::vector<Vec>& cores);
  };
}
