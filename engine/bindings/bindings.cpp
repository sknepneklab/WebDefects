/* This file is part of WebDefects. The engine as a class of a WebAssembly module. Functions that can fail return what went
   wrong, or an empty text. */

#include <emscripten/bind.h>

#include "field.hpp"
#include "lattice.hpp"

#include <algorithm>
#include <memory>

using namespace emscripten;
using namespace webdefects;

namespace
{
  /** A copy, because the memory of the module can move when it grows */
  template <typename T> val copied(const char* type, const std::vector<T>& data) { return val::global(type).new_(val(typed_memory_view(data.size(), data.data()))); }

  val flat(const std::vector<Vec>& data)
  {
    std::vector<float> out;
    out.reserve(3 * data.size());
    for (const Vec& v : data) out.insert(out.end(), {static_cast<float>(v.x), static_cast<float>(v.y), static_cast<float>(v.z)});
    return copied("Float32Array", out);
  }

  val flat(const std::vector<Triangle>& data)
  {
    std::vector<int> out;
    out.reserve(3 * data.size());
    for (const Triangle& t : data) out.insert(out.end(), t.begin(), t.end());
    return copied("Uint32Array", out);
  }

  Hold hold(int code) { return code == 1 ? Hold::along : code == 2 ? Hold::across : Hold::free; }

  class Engine
  {
    template <typename F> static std::string attempt(F f)
    {
      try { f();  return ""; }
      catch (const std::exception& e) { std::string what = e.what();  return what.empty() ? "Something went wrong." : what; }
    }
    Model& model() const { if (_model) return *_model;  throw std::invalid_argument("There is nothing yet."); }
    Field& field() const { if (auto* m = dynamic_cast<Field*>(_model.get())) return *m;  throw std::invalid_argument("This is for the smooth model."); }
    Lattice& lattice() const { if (auto* m = dynamic_cast<Lattice*>(_model.get())) return *m;  throw std::invalid_argument("This is for the model on a lattice."); }

    static Mesh surface(const std::string& name, int n, double shape)
    {
      if (n < 16 || n > 256) throw std::invalid_argument("The number of points on a side has to be between 16 and 256.");
      if (name == "box") return Mesh::box(n);
      if (name == "disc") return Mesh::disc(n);
      if (name == "ring") return Mesh::ring(n, shape);
      if (name == "sphere") return Mesh::sphere(n);
      if (name == "ellipsoid") return Mesh::ellipsoid(n, shape);
      if (name == "torus") return Mesh::torus(n, shape);
      if (name == "bump") return Mesh::bump(n, shape);
      if (name == "cone") return Mesh::cone(n, shape);
      if (name == "pretzel") return Mesh::pretzel(n);
      throw std::invalid_argument("There is no surface " + name + ".");
    }

    /** Two places at some distance in the middle of what one sees at the beginning */
    std::array<Vec, 2> places(double distance) const
    {
      const Mesh& m = _model->mesh();
      const double half = 0.5 * distance;
      if (m.length > 0)
      {
        const Vec middle{0.5 * m.length, 0.5 * m.height, 0};
        return {middle + Vec{half, 0, 0}, middle - Vec{half, 0, 0}};
      }
      // From above if there is a wall, and otherwise from the direction -y
      const bool above = m.euler == 1 || m.flat;
      const Vec eye = above ? Vec{0, 0, 1} : Vec{0, -1, 0}, side{1, 0, 0};
      std::array<Vec, 2> out;
      for (int k = 0; k < 2; k++)
      {
        double least = 1e300;
        for (int v = 0; v < m.size(); v++)
        {
          if (dot(m.normal[v], eye) <= 0) continue;
          const Vec d = m.at[v] - side * (k ? -half : half);
          const Vec across = d - eye * dot(d, eye);
          const double r = dot(across, across) - 1e-3 * dot(d, eye);
          if (r < least) { least = r;  out[k] = m.at[v]; }
        }
      }
      return out;
    }

  public:
    /** kind: "field", "lattice" or "mixed" */
    std::string make(const std::string& kind, const std::string& name, int n, double shape, int p, int seed)
    {
      return attempt([&]
      {
        if (kind == "field") _model = std::make_unique<Field>(surface(name, n, shape), p, static_cast<unsigned>(seed));
        else if (kind == "lattice" || kind == "mixed")
        {
          if (n > 256) throw std::invalid_argument("The number of points on a side has to be between 16 and 256.");
          _model = std::make_unique<Lattice>(n, kind == "mixed", static_cast<unsigned>(seed));
        }
        else throw std::invalid_argument("There is no model " + kind + ".");
        _kept.clear();
      });
    }

    std::string settings(const val& o)
    {
      return attempt([&]
      {
        const val keys = val::global("Object").call<val>("keys", o);
        for (int i = 0, n = keys["length"].as<int>(); i < n; i++)
        {
          const std::string key = keys[i].as<std::string>();
          if (key == "core") field().core(o[key].as<double>());
          else if (key == "contrast") field().contrast(o[key].as<double>());
          else if (key == "walls") field().walls(hold(o[key][0].as<int>()), hold(o[key][1].as<int>()));
          else if (key == "temperature") lattice().temperature(o[key].as<double>());
          else if (key == "mix") lattice().mix(o[key].as<double>());
          else if (key == "clusters") lattice().clusters(o[key].as<bool>());
          else throw std::invalid_argument("There is no setting " + key + ".");
        }
      });
    }

    // How it begins
    std::string aligned(double angle) { return attempt([&] { model().aligned(angle); }); }
    std::string random() { return attempt([&] { model().random(); }); }
    std::string one(int charge, double turn) { return attempt([&] { field().one(charge, turn); }); }
    std::string pair(double distance, int charge) { return attempt([&] { const auto at = places(distance);  model().insert(at[0], at[1], charge); }); }
    std::string twins(double distance, int charge) { return attempt([&] { for (const Vec& at : places(distance)) model().insert_single(at, charge); }); }
    std::string load(const val& values, double time, int steps) { return attempt([&] { model().state(convertJSArrayToNumberVector<double>(values));  model().clock(time, steps); }); }
    void seed(int seed) { if (_model) _model->seed(static_cast<unsigned>(seed)); }

    // Changes by hand
    std::string insert(double x1, double y1, double z1, double x2, double y2, double z2, int charge) { return attempt([&] { model().insert({x1, y1, z1}, {x2, y2, z2}, charge); }); }
    std::string insert_single(double x, double y, double z, int charge) { return attempt([&] { model().insert_single({x, y, z}, charge); }); }
    std::string shift(double x1, double y1, double z1, double x2, double y2, double z2) { return attempt([&] { model().shift({x1, y1, z1}, {x2, y2, z2}); }); }
    std::string comb(double x, double y, double z, double dx, double dy, double dz, double radius) { return attempt([&] { model().comb({x, y, z}, {dx, dy, dz}, radius); }); }
    std::string stir(double x, double y, double z, double radius) { return attempt([&] { model().stir({x, y, z}, radius); }); }
    std::string shake(double amount) { return attempt([&] { field().shake(amount); }); }
    void remember() { _kept.push_back({_model->state(), _model->time(), _model->steps()}); }
    void forget_first() { if (!_kept.empty()) _kept.erase(_kept.begin()); }
    void go_back()
    {
      if (_kept.empty()) return;
      _model->state(_kept.back().state);
      _model->clock(_kept.back().time, _kept.back().steps);
      _kept.pop_back();
    }

    void run(int n) { _model->run(n); }
    /** How much time passes in one step */
    double step() const { if (const auto* f = dynamic_cast<Field*>(_model.get())) return f->step_length();  return 1; }

    // What there is to see
    val mesh() const
    {
      const Mesh& m = _model->mesh();
      val o = val::object();
      o.set("at", flat(m.at));
      o.set("normal", flat(m.normal));
      o.set("first", flat(m.first));
      o.set("second", flat(m.second));
      o.set("triangles", flat(m.triangles));
      o.set("gauss", copied("Float64Array", m.smooth_curvature()));
      o.set("curvature", copied("Float64Array", m.curvature));
      o.set("area", copied("Float64Array", m.area));
      o.set("wall", copied("Int32Array", m.wall));
      o.set("along", copied("Float64Array", m.along));
      o.set("marks", copied("Int32Array", m.marks));
      o.set("levels", copied("Int32Array", m.levels));
      val shown = val::object();
      shown.set("at", flat(m.shown.at));
      shown.set("normal", flat(m.shown.normal));
      shown.set("from", copied("Int32Array", m.shown.from));
      shown.set("triangles", flat(m.shown.triangles));
      o.set("shown", shown);
      o.set("length", m.length);
      o.set("height", m.height);
      o.set("flat", m.flat);
      o.set("squares", m.squares);
      o.set("extent", m.extent);
      o.set("euler", m.euler);
      return o;
    }
    /** p times the angle at the first few marks, and how good the order is there: phase, S, phase, S, ... */
    val angles(int count) const
    {
      const Mesh& m = _model->mesh();
      const int n = std::min(count, static_cast<int>(m.marks.size()));
      const auto state = _model->state();
      std::vector<float> out;
      out.reserve(2 * n);
      for (int i = 0; i < n; i++)
      {
        const double x = state[m.marks[i]], y = state[m.size() + m.marks[i]];
        out.push_back(static_cast<float>(std::atan2(y, x)));
        out.push_back(static_cast<float>(std::hypot(x, y)));
      }
      return copied("Float32Array", out);
    }
    val values(const std::string& name) const { return copied("Float32Array", _model->values(name)); }
    val state() const { return copied("Float64Array", _model->state()); }
    val status() const
    {
      val o = val::object();
      for (const auto& [name, value] : _model->numbers()) o.set(name, value);
      o.set("time", _model->time());
      o.set("steps", static_cast<double>(_model->steps()));
      return o;
    }
    /** Seven numbers for each defect: its place, the normal there, and its charge in units of the smallest one */
    val spots() const
    {
      std::vector<double> out;
      for (const Spot& s : _model->spots(_model->together())) out.insert(out.end(), {s.at.x, s.at.y, s.at.z, s.normal.x, s.normal.y, s.normal.z, static_cast<double>(s.charge)});
      return copied("Float64Array", out);
    }
    val strings() const { return copied("Float32Array", lattice().strings()); }
    val correlation(int m) const { return copied("Float64Array", lattice().correlation(m)); }
    /** Averages over some sweeps, for the background */
    val measure(int sweeps)
    {
      const auto m = lattice().measure(sweeps);
      val o = val::object();
      o.set("energy", m.energy);
      o.set("energy2", m.energy2);
      o.set("bend", m.bend);
      o.set("current2", m.current2);
      o.set("order", m.order);
      o.set("defects", m.defects);
      return o;
    }
    /** The charge inside a loop through some places: three numbers for each. The answer has an error, or the loop. */
    val loop(const val& places) const
    {
      val o = val::object();
      const std::string error = attempt([&]
      {
        const auto xyz = convertJSArrayToNumberVector<double>(places);
        std::vector<int> through;
        for (std::size_t i = 0; i + 2 < xyz.size(); i += 3)
        {
          const int v = nearest_vertex(_model->mesh(), {xyz[i], xyz[i + 1], xyz[i + 2]});
          if (through.empty() || through.back() != v) through.push_back(v);
        }
        const Loop l = model().loop(through);
        o.set("path", copied("Int32Array", l.path));
        o.set("turning", l.turning);
        o.set("bending", l.bending);
        o.set("inside", l.inside);
        o.set("plus", l.plus);
        o.set("minus", l.minus);
        o.set("closed", l.closed);
        o.set("hole", l.hole);
      });
      if (!error.empty()) o.set("error", error);
      return o;
    }

  private:
    struct Kept { std::vector<double> state;  double time;  long steps; };
    std::unique_ptr<Model> _model;
    std::vector<Kept> _kept;
  };
}

EMSCRIPTEN_BINDINGS(webdefects)
{
  class_<Engine>("Engine")
    .constructor<>()
    .function("make", &Engine::make).function("settings", &Engine::settings)
    .function("aligned", &Engine::aligned).function("random", &Engine::random).function("one", &Engine::one)
    .function("pair", &Engine::pair).function("twins", &Engine::twins).function("load", &Engine::load).function("seed", &Engine::seed)
    .function("insert", &Engine::insert).function("insert_single", &Engine::insert_single).function("shift", &Engine::shift)
    .function("comb", &Engine::comb).function("stir", &Engine::stir).function("shake", &Engine::shake)
    .function("remember", &Engine::remember).function("forget_first", &Engine::forget_first).function("go_back", &Engine::go_back)
    .function("run", &Engine::run).function("step", &Engine::step)
    .function("mesh", &Engine::mesh).function("angles", &Engine::angles).function("values", &Engine::values).function("state", &Engine::state)
    .function("status", &Engine::status).function("spots", &Engine::spots).function("strings", &Engine::strings)
    .function("correlation", &Engine::correlation).function("measure", &Engine::measure).function("loop", &Engine::loop);
}
