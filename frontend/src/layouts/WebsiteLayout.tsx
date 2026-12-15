import { lazy, Suspense, useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  ArrowUpRight,
  ArrowDown,
  Menu,
  X,
  Activity,
  Layers,
  Box,
} from "lucide-react";
import { VertexLogo } from "../components/VertexLogo";
import "../vertex.css";
const Motor = lazy(() => import("../Motor"));
const sections = [
  "Platform",
  "Technology",
  "Simulation",
  "Solutions",
  "About",
  "Docs",
];
function Launch({ full = false }) {
  return (
    <Link className="cta" to="/studio">
      Launch {full ? "VERTEX " : ""}Studio <ArrowUpRight size={17} />
    </Link>
  );
}
export function WebsiteLayout() {
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false),
    [rpm, set] = useState(1500),
    [annotation, toggle] = useState(false),
    [view, change] = useState(0);
  useEffect(() => {
    setMenu(false);
    document
      .getElementById(pathname.slice(1) || "home")
      ?.scrollIntoView?.({ behavior: "instant" });
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [pathname]);
  return (
    <main className="website" id="home">
      <header className="siteNav glass">
        <Link aria-label="VERTEX home" to="/">
          <VertexLogo />
        </Link>
        <nav className={menu ? "expanded" : ""}>
          {sections.map((n) => (
            <NavLink
              key={n}
              to={"/" + n.toLowerCase()}
              onClick={() => setMenu(false)}
            >
              {n}
            </NavLink>
          ))}
        </nav>
        <Launch />
        <button
          aria-label="Navigation menu"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
      </header>
      <section className="hero">
        <div className="pitch">
          <small>
            <i /> Industrial intelligence
          </small>
          <h1>
            See what
            <br />
            <span>others can’t</span>
            <b>.</b>
          </h1>
          <p>
            Monitor machine health, diagnose faults and simulate failures with
            real-time signals and AI.
          </p>
          <div className="actions">
            <Launch full />
            <Link className="cta alt" to="/technology">
              Explore technology <ArrowDown size={16} />
            </Link>
          </div>
        </div>
        <div className="visual">
          <Suspense
            fallback={
              <div className="pulse">
                <VertexLogo />
              </div>
            }
          >
            <Motor
              hero
              mode={["Solid", "Cutaway", "Thermal"][view]}
              temp={58}
              rpm={300}
            />
          </Suspense>
        </div>
        <div className="rail">
          <Link to="/platform">
            <ArrowDown size={16} /> Scroll to explore
          </Link>
          <div>
            {["Assembly", "Cutaway", "Thermal"].map((v, i) => {
              const Icon = [Box, Layers, Activity][i];
              return (
                <button
                  key={v}
                  aria-pressed={i === view}
                  onClick={() => change(i)}
                >
                  <Icon size={16} />
                  {v}
                </button>
              );
            })}
          </div>
        </div>
      </section>
      <section id="platform" className="story">
        <div>
          <small>01 / Platform</small>
          <h2>
            Intelligence.
            <br />
            Engineered.
          </h2>
          <p>
            Follow a shaft’s vibration signature through a spectrum, a health
            assessment and an inspection record.
          </p>
          <Link to="/studio/monitor">Open monitoring ↗</Link>
        </div>
        <div className="glass instrument" id="technology">
          <small>02 / Signal preview · illustrative</small>
          <svg viewBox="0 0 480 200">
            <path
              d={
                "M" +
                Array.from({ length: 481 }, (_, x) => {
                  const t = (x * rpm) / 30000;
                  return (
                    x +
                    "," +
                    (100 +
                      54 * Math.sin(t) +
                      14 * Math.sin(3 * t) +
                      7 * Math.sin(13 * t))
                  );
                }).join(" L")
              }
              fill="none"
              stroke="#00e5b0"
              strokeWidth="1.6"
            />
          </svg>
          <label>
            Rotation · {rpm} RPM / {(rpm / 60).toFixed(1)} Hz
            <input
              type="range"
              min="300"
              max="3600"
              step="60"
              value={rpm}
              onChange={(e) => set(+e.target.value)}
            />
          </label>
        </div>
      </section>
      <section id="simulation" className="story">
        <div>
          <small>03 / Simulation Lab</small>
          <h2>Inside the motor.</h2>
          <p>
            Separate the bearings, inspect the stator and explore a fault
            without connecting hardware. The motor is an illustrative template.
          </p>
          <Link to="/studio/simulation">Enter Simulation Lab ↗</Link>
        </div>
        <div className="instrument glass">
          <small>Surface inspection · illustration</small>
          <svg viewBox="0 0 400 190">
            <defs>
              <linearGradient id="metal" x2="0.8" y2="1">
                <stop stopColor="#444" />
                <stop offset=".45" stopColor="#eee" />
                <stop offset="1" stopColor="#555" />
              </linearGradient>
            </defs>
            <circle
              cx="200"
              cy="95"
              r="66"
              stroke="url(#metal)"
              strokeWidth="47"
            />
            <path
              d="M231 13l-8 17 6 4-12 20"
              stroke="black"
              fill="none"
              strokeWidth="3"
            />
            {annotation && (
              <g stroke="#00e5b0" fill="none">
                <rect x="207" y="6" width="35" height="55" />
                <path d="M242 30h60" />
                <text x="310" y="35" fill="white" stroke="none">
                  Crack
                </text>
              </g>
            )}
          </svg>
          <button onClick={() => toggle(!annotation)}>
            {annotation ? "Hide" : "Show"} inspection annotation
          </button>
        </div>
      </section>
      <section id="solutions" className="story">
        <div>
          <small>04 / Maintenance</small>
          <h2>Anticipate change.</h2>
          <p>
            Compare trends with asset limits. Review alerts alongside prior work
            before scheduling an inspection.
          </p>
          <Link to="/studio/maintenance">Review maintenance ↗</Link>
        </div>
        <div className="instrument glass">
          <small>Intelligence / Example</small>
          <h3>What does a peak at 25 Hz mean?</h3>
          <p>
            At 1,500 RPM the shaft turns 25 times per second. A peak there may
            indicate imbalance. Compare with a baseline at the same load before
            drawing a conclusion.
          </p>
          <Link to="/studio/intelligence">Ask about your asset ↗</Link>
        </div>
      </section>
      <section id="about" className="story">
        <div>
          <small>05 / About VERTEX</small>
          <h2>Built for real engineering.</h2>
          <p>
            FastAPI streams acquisition windows over WebSockets. Studio
            distinguishes simulated signals, replay and live hardware throughout
            analysis.
          </p>
          <Link id="docs" to="/studio/docs">
            Technical documentation ↗
          </Link>
        </div>
        <Launch full />
      </section>
    </main>
  );
}
