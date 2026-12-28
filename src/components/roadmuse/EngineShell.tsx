import { memo, useEffect, type ReactNode } from "react";

// The planner, the ride and the dialog exactly as the ride engine (public/engine) expects them.
// The engine finds these elements by id and changes them itself, so this component holds no
// state and never renders twice. Tests in tests/*.test.mjs read this file for ids and icons.

const ENGINE = "/engine/app.mjs";

declare global {
  interface Window {
    roadmuse?: {
      pick(id: string, go?: boolean): boolean;
      demo(): void;
      plan(): void;
    };
    __roadmuseLoaded?: boolean;
  }
}

function EIcon({ icon }: { icon: string }) {
  return (
    <svg aria-hidden="true" data-id={icon}>
      <use href={`/engine/assets/icons.svg#${icon}`} />
    </svg>
  );
}

function useEngine() {
  useEffect(() => {
    // The engine binds to the page once. If this screen is ever mounted a second time
    // (coming back from another page), start clean instead of binding twice.
    if (window.__roadmuseLoaded) {
      window.location.reload();
      return;
    }
    window.__roadmuseLoaded = true;
    const script = document.createElement("script");
    script.type = "module";
    script.src = ENGINE;
    document.head.append(script);
  }, []);
}

export const EngineShell = memo(function EngineShell({ children }: { children: ReactNode }) {
  useEngine();
  return (
    <>
      <main id="planner">
        <div className="hero rm">
          <picture className="cover">
            <source media="(max-width:680px)" srcSet="/engine/assets/coast-sm.webp" />
            <img
              src="/engine/assets/coast.webp"
              width={1672}
              height={941}
              alt=""
              fetchPriority="high"
            />
          </picture>
          <header>
            <div className="brand">
              <img src="/engine/assets/mark.svg" width={40} height={36} alt="" />
              Roadmuse
            </div>
            <nav aria-label="Route tools">
              <button id="explore" className="navbtn">
                <EIcon icon="Compass" />
                <span>Explore</span>
              </button>
              <button id="saved" className="navbtn">
                <EIcon icon="Bookmark" />
                <span>
                  Saved<span className="wide"> routes</span>
                </span>
              </button>
              <button className="round help" title="How it works" aria-label="How it works">
                <EIcon icon="CircleHelp" />
              </button>
            </nav>
          </header>
          <section className="main">
            <div className="kicker">
              <EIcon icon="Earth" />
              3D ROUTE SIMULATOR
            </div>
            <h1>
              Drive{" "}
              <em>
                anywhere<span>.</span>
              </em>
            </h1>
            <p className="lead">See your route from the driver’s seat.</p>
            <form id="plan" autoComplete="off">
              <div className="locations glass">
                <div className="field">
                  <EIcon icon="CircleDot" />
                  <div className="input">
                    <label htmlFor="from">From</label>
                    <input
                      id="from"
                      required
                      maxLength={200}
                      spellCheck={false}
                      placeholder="Starting point"
                      role="combobox"
                      aria-expanded="false"
                      aria-autocomplete="list"
                      aria-controls="fromlist"
                    />
                  </div>
                  <button
                    id="locate"
                    type="button"
                    className="round clear"
                    title="Use my location"
                    aria-label="Use my location"
                  >
                    <EIcon icon="LocateFixed" />
                  </button>
                  <div
                    className="options"
                    id="fromlist"
                    role="listbox"
                    aria-label="Starting places"
                    hidden
                  ></div>
                </div>
                <button
                  id="swap"
                  type="button"
                  className="round"
                  title="Swap locations"
                  aria-label="Swap locations"
                >
                  <EIcon icon="Repeat2" />
                </button>
                <div className="field">
                  <EIcon icon="MapPin" />
                  <div className="input">
                    <label htmlFor="to">To</label>
                    <input
                      id="to"
                      required
                      maxLength={200}
                      spellCheck={false}
                      placeholder="Destination"
                      role="combobox"
                      aria-expanded="false"
                      aria-autocomplete="list"
                      aria-controls="tolist"
                    />
                  </div>
                  <button
                    id="pin"
                    type="button"
                    title="Pick points on the map"
                    aria-label="Pick points on the map"
                    className="round clear"
                  >
                    <EIcon icon="Map" />
                  </button>
                  <div
                    className="options"
                    id="tolist"
                    role="listbox"
                    aria-label="Destinations"
                    hidden
                  ></div>
                </div>
              </div>
              <fieldset id="vehicles">
                <legend className="sr">Choose a vehicle</legend>
              </fieldset>
              <button id="start" type="submit" className="primary">
                <EIcon icon="Play" />
                <span>Start drive</span>
              </button>
              <p id="status" role="status" hidden></p>
              <div className="quick">
                <button id="pick" type="button">
                  <EIcon icon="MapPinPlus" />
                  Pick on map
                </button>
                <span></span>
                <button type="button" id="import">
                  <EIcon icon="FileUp" />
                  Import track
                </button>
              </div>
              <input type="file" id="file" accept=".gpx,.geojson,.json" hidden />
            </form>
          </section>
          <footer>
            <button id="demo">
              <span className="sample-icon">
                <EIcon icon="Play" />
              </span>
              <span>
                Try a sample drive <b>Monaco circuit</b>
              </span>
            </button>
            <a className="scrollcue" href="#drives">
              <span>Famous drives</span>
              <EIcon icon="ChevronDown" />
            </a>
            <div className="photo-caption">
              <EIcon icon="MapPin" />
              <span>Amalfi Coast, Italy</span>
            </div>
          </footer>
        </div>
        {children}
      </main>
      <section id="ride" className="rm" aria-label="Ride along the route" hidden>
        <canvas
          id="world"
          aria-label="Three-dimensional view of the route. Drag to look around, tap to pause."
        ></canvas>
        <div id="real"></div>
        <div className="rtop">
          <button
            id="back"
            type="button"
            className="rb"
            title="Back to planner"
            aria-label="Back to planner"
          >
            <EIcon icon="X" />
          </button>
          <div className="where">
            <strong id="rideName"></strong>
            <small id="roadName"></small>
            <small id="sceneKind">Approximate 3D simulation</small>
          </div>
          <button
            id="guide"
            type="button"
            className="rb wide"
            title="Route guide"
            aria-label="Route guide"
          >
            <EIcon icon="BookOpen" />
            <span>Guide</span>
          </button>
          <button id="save" type="button" className="rb" title="Save route" aria-label="Save route">
            <EIcon icon="Bookmark" />
          </button>
          <button
            id="sound"
            type="button"
            className="rb"
            title="Sound"
            aria-label="Sound"
            aria-pressed="false"
          >
            <EIcon icon="VolumeX" />
          </button>
          <button
            id="full"
            type="button"
            className="rb"
            title="Full screen"
            aria-label="Full screen"
          >
            <EIcon icon="Maximize" />
          </button>
        </div>
        <div id="cue" role="status" hidden></div>
        <button id="mini" type="button" aria-label="Open the map of the route">
          <canvas id="trace"></canvas>
        </button>
        <div id="ahead"></div>
        <div className="pedals">
          <button id="brake" type="button">
            Brake
          </button>
          <button id="gas" type="button">
            Drive
          </button>
        </div>
        <form id="sheet" hidden aria-label="Light and comfort" onSubmit={(e) => e.preventDefault()}>
          <label className="block">
            <span>
              Time of day <b id="hourText"></b>
            </span>
            <input id="hour" type="range" min="4.5" max="22.5" step="0.5" />
          </label>
          <label>
            Drive yourself <input type="checkbox" id="self" />
          </label>
          <label>
            Calm camera <input type="checkbox" id="calm" />
          </label>
          <label>
            Photos of places ahead <input type="checkbox" id="showPhotos" />
          </label>
          <label>
            Picture detail{" "}
            <select id="quality">
              <option value="auto">Automatic</option>
              <option value="high">High</option>
              <option value="mid">Medium</option>
              <option value="low">Low</option>
            </select>
          </label>
          <details>
            <summary>Where the pictures come from</summary>
            <ul id="sources"></ul>
          </details>
        </form>
        <div id="dock">
          <button id="toPhotos" type="button" hidden>
            <EIcon icon="SkipForward" />
            <span></span>
          </button>
          <div className="dockrow">
            <div className="views" role="group" aria-label="View">
              <button type="button" data-view="seat" title="Driver · approximate 3D simulation">
                <EIcon icon="Gauge" />
                Driver
              </button>
              <button type="button" data-view="chase" title="Outside · approximate 3D simulation">
                <EIcon icon="CarFront" />
                Outside
              </button>
              <button type="button" data-view="drone" title="Drone · approximate 3D simulation">
                <EIcon icon="Plane" />
                Drone
              </button>
              <button type="button" data-view="real">
                <EIcon icon="Images" />
                Real photos
              </button>
            </div>
            <div id="speed">
              <b>0</b> <small>km/h</small> <span id="slope" hidden></span>
            </div>
            <button
              id="more"
              type="button"
              className="rb"
              title="Light and comfort"
              aria-label="Light and comfort"
              aria-expanded="false"
              aria-controls="sheet"
            >
              <EIcon icon="SlidersHorizontal" />
            </button>
          </div>
          <div className="player">
            <button id="play" type="button" aria-label="Pause">
              <EIcon icon="Pause" />
            </button>
            <div id="strip"></div>
            <button
              id="rate"
              type="button"
              className="rb"
              title="Playback speed"
              aria-label="Playback speed"
            >
              1×
            </button>
          </div>
          <div className="credits" id="credits"></div>
        </div>
        <div className="arrival" hidden>
          <h2 id="arrival"></h2>
          <p id="summary"></p>
          <div id="arrivalGuide"></div>
          <div className="acts">
            <button className="primary" id="again" type="button">
              Ride it again
            </button>
            <button id="done" type="button">
              Plan another route
            </button>
          </div>
        </div>
        <div className="intro">
          <canvas id="overview" aria-hidden="true"></canvas>
          <strong id="introName"></strong>
          <div id="introFacts"></div>
          <div id="introBar"></div>
          <div id="introCredit"></div>
          <div className="introRow">
            <span id="introText" role="status"></span>
            <button id="skip" type="button">
              Skip
            </button>
          </div>
        </div>
      </section>
      <dialog id="modal" className="rm">
        <div className="modal-head">
          <h2 id="dialogTitle"></h2>
          <button className="round close" aria-label="Close dialog">
            <EIcon icon="X" />
          </button>
        </div>
        <div id="body"></div>
      </dialog>
      <div id="toast" className="rm" role="status" hidden></div>
      <noscript>Roadmuse needs JavaScript to calculate and play routes.</noscript>
    </>
  );
});
