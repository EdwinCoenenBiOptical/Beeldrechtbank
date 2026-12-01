"use client";
import { useEffect, useState } from "react";
import { usePortalAccess } from "../lib/portal/use-access";
import { browserClient } from "../lib/supabase/browser";
import {SiteFooter} from "../components/SiteFooter";
import { AuthPanel } from "../components/AuthPanel";
import { PricingPanel } from "../components/PricingPanel";
import type { Drawing } from "../lib/catalogue/types";
import { AccountWorkspace, accountPages } from "../components/AccountWorkspace";
import { AccountPanel } from "../components/AccountPanel";

const date = (s: string) =>
  new Date(s + "T12:00:00").toLocaleDateString("nl-NL");
export default function Home() {
  const { access, refresh: refreshAccess } = usePortalAccess();
  const [drawings, setDrawings] = useState<Drawing[]>([]),
    [error, setError] = useState("");
  const [page, setPage] = useState("beeldbank"),
    [selectedId, setSelectedId] = useState("");
  const [q, setQ] = useState(""),
    [court, setCourt] = useState(""),
    [suspect, setSuspect] = useState(""),
    [lawyer, setLawyer] = useState(""),
    [caseName, setCase] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [sort, setSort] = useState("new"),
    [view, setView] = useState("grid");
  const [zoom, setZoom] = useState(false);
  const [resultPage,setResultPage]=useState(1),[total,setTotal]=useState(0),[more,setMore]=useState(false),[loading,setLoading]=useState(false),[courts,setCourts]=useState<string[]>([]),[revision,setRevision]=useState(0);
  const [detail,setDetail]=useState<Drawing|null>(null),[detailLoading,setDetailLoading]=useState(false);
  useEffect(()=>{setResultPage(1)},[q,court,suspect,lawyer,caseName,from,to,sort]);
  useEffect(()=>{
    if(access.phase!=="approved"||page!=="beeldbank"){setDrawings([]);return;}
    const controller=new AbortController();setLoading(true);setError("");
    const timer=setTimeout(()=>{
      setDrawings([]);
      fetch('/api/catalogue/search',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',signal:controller.signal,body:JSON.stringify({q,court,suspect,lawyer,caseName,from,to,sort,page:resultPage})})
      .then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error||'Zoeken is niet gelukt.');return data;})
      .then(data=>{if(!controller.signal.aborted){setDrawings(data.drawings||[]);setTotal(data.total||0);setMore(!!data.has_more);setCourts(data.courts||[]);}})
      .catch(e=>{if(!controller.signal.aborted)setError(e.message)})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false)});
    },450);
    return()=>{clearTimeout(timer);controller.abort();};
  },[access.phase,page,q,court,suspect,lawyer,caseName,from,to,sort,resultPage,revision]);
  useEffect(()=>{
    if(access.phase!=="approved"||page!=="tekening"||!selectedId){setDetail(null);return;}
    const controller=new AbortController();setDetail(null);setDetailLoading(true);setError("");
    fetch('/api/drawings/'+encodeURIComponent(selectedId),{cache:'no-store',signal:controller.signal})
    .then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error||'Tekening niet beschikbaar.');return data;})
    .then(data=>{if(!controller.signal.aborted)setDetail(data.drawing)})
    .catch(e=>{if(!controller.signal.aborted)setError(e.message)})
    .finally(()=>{if(!controller.signal.aborted)setDetailLoading(false)});
    return()=>controller.abort();
  },[access.phase,page,selectedId]);
  useEffect(() => {
    function route() {
      const hash = location.hash.slice(1) || "beeldbank";
      setPage(hash.split("/")[0]);
      setSelectedId(hash.startsWith("tekening/") ? hash.split("/")[1] : "");
      setZoom(false);
    }
    route();
    window.addEventListener("hashchange", route);
    return () => window.removeEventListener("hashchange", route);
  }, []);
  const selected = detail && String(detail.id)===selectedId ? detail : null;
  const isSample = false;
  function reset() {
    setQ("");
    setCourt("");
    setSuspect("");
    setLawyer("");
    setCase("");
    setFrom("");
    setTo("");
  }
  const filtered = drawings;
  const authMode = ["inloggen", "registreren", "herstellen"].includes(page)
    ? (page as "inloggen" | "registreren" | "herstellen")
    : "inloggen";
  async function logout() {
    try {
      await browserClient().auth.signOut();
      location.hash = "inloggen";
      void refreshAccess();
    } catch {
      setError("Uitloggen is niet gelukt. Probeer opnieuw.");
    }
  }
  const loggedIn = access.phase === "approved" || access.phase === "restricted";
  const publicAuth = access.phase === "guest";
  const member = access.phase === "approved";
  return (
    <>
      <header className="portal-header">
        <a href="#beeldbank" className="brand">
          nicole van den hout<small>Rechtbanktekeningen · Beeldrechtbank</small>
        </a>
        <nav aria-label="Hoofdnavigatie">
          {member && (
            <>
              <a href="#beeldbank" className="optional">
                Beeldbank
              </a>
              <a href="#informatie" className="optional">
                Over de beeldbank
              </a>
            </>
          )}
          {loggedIn ? (
            <>
              <a href="#account">Mijn account</a>
              <button className="pill" onClick={logout}>
                Uitloggen
              </button>
            </>
          ) : (
            publicAuth && (
              <a href="#inloggen" className="pill">
                Inloggen
              </a>
            )
          )}
        </nav>
      </header>
      <main className={publicAuth ? "wrap portal-auth-wrap" : "wrap"}>
        {access.phase === "loading" && (
          <section className="pagehead">
            <h2>Beeldrechtbank</h2>
            <p role="status">Toegang controleren…</p>
          </section>
        )}
        {access.phase === "error" && (
          <section className="pagehead">
            <h2>Toegang controleren</h2>
            <p role="alert">{access.message}</p>
            <button className="primary" onClick={() => void refreshAccess()}>
              Opnieuw proberen
            </button>
          </section>
        )}
        {publicAuth && <AuthPanel mode={authMode} />}
        {access.phase === "restricted" && <AccountPanel drawings={drawings} />}
        {member && (
          <>
            {page === "beeldbank" && (
              <>
                <section className="hero">
                  <div>
                    <div className="eyebrow">Het verhaal achter de zitting</div>
                    <h1>Rechtspraak. In beeld.</h1>
                    <p>
                      Rechtbanktekeningen door Nicole van den Hout.
                      <br />
                      Vind het beeld dat jouw verhaal vertelt.
                    </p>
                  </div>
                  <div className="hero-note">
                    <span>
                      Met de hand getekend.
                      <br />
                      Van dichtbij gezien.
                    </span>
                    Een eigen blik op de Nederlandse rechtszaal.
                  </div>
                </section>
                <form
                  className="searchbar"
                  onSubmit={(e) => {e.preventDefault();setResultPage(1);setRevision(n=>n+1)}}
                >
                  <input
                    aria-label="Zoek in de beeldbank"
                    placeholder="Zoek op zaak, naam of trefwoord…"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                  />
                  <button className="primary">Zoeken</button>
                </form>
                <section className="filters" aria-label="Filters">
                  <div className="field">
                    <label>Datum · van / tot</label>
                    <div className="datepair">
                      <input
                        aria-label="Datum vanaf"
                        type="date"
                        value={from}
                        onChange={(e) => setFrom(e.target.value)}
                      />
                      <input
                        aria-label="Datum tot en met"
                        type="date"
                        value={to}
                        onChange={(e) => setTo(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="court">Rechtbank</label>
                    <select
                      id="court"
                      value={court}
                      onChange={(e) => setCourt(e.target.value)}
                    >
                      <option value="">Alle rechtbanken</option>
                      {courts
                        .map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                    </select>
                  </div>
                  {[
                    ["suspect", "Naam verdachte", suspect, setSuspect],
                    ["lawyer", "Naam advocaat", lawyer, setLawyer],
                    ["case", "Naam zaak", caseName, setCase],
                  ].map(([id, label, value, set]) => (
                    <div className="field" key={String(id)}>
                      <label htmlFor={String(id)}>{String(label)}</label>
                      <input
                        id={String(id)}
                        value={String(value)}
                        onChange={(e) =>
                          (set as (s: string) => void)(e.target.value)
                        }
                        placeholder="Alle"
                      />
                    </div>
                  ))}
                </section>
                <div className="toolbar">
                  <div>
                    <span className="count" aria-live="polite">
                      {loading ? "Zoeken…" : `${total} tekeningen · pagina ${resultPage}`}
                    </span>{" "}
                    <button className="textlink" onClick={reset}>
                      Wis filters
                    </button>
                  </div>
                  <div className="tools">
                    <select
                      aria-label="Sorteren"
                      value={sort}
                      onChange={(e) => setSort(e.target.value)}
                    >
                      <option value="new">Nieuwste eerst</option>
                      <option value="old">Oudste eerst</option>
                      <option value="title">Titel A–Z</option>
                    </select>
                    <div className="switch">
                      {["grid", "list"].map((v) => (
                        <button
                          key={v}
                          className={view === v ? "on" : ""}
                          aria-pressed={view === v}
                          onClick={() => setView(v)}
                        >
                          {v === "grid" ? "Raster" : "Lijst"}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                {error && <p role="alert">{error}</p>}
                <div className={"gallery " + (view === "list" ? "list" : "")}>
                  {filtered.map((d) => (
                    <article className="card" key={d.id}>
                      <a className="picture" href={"#tekening/" + d.id}>
                        <img
                          src={d.preview}
                          alt={
                            "Rechtbanktekening door Nicole van den Hout, archiefbeeld " +
                            d.id
                          }
                          loading="lazy"
                        />
                      </a>
                      <a className="caption" href={"#tekening/" + d.id}>
                        <div>
                          <strong>
                            {[d.suspect, d.caseName]
                              .filter((value) => value?.trim())
                              .join(" · ") || d.title}
                          </strong>
                          <p>
                            {[d.date ? date(d.date) : "", d.court]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                        <span className="arrow">↗</span>
                      </a>
                    </article>
                  ))}
                  {!filtered.length && !error && (
                    <div className="empty">
                      <h3>
                        {loading ? "Tekeningen laden…" : "Geen tekeningen gevonden"}
                      </h3>
                      {!loading && (
                        <button className="secondary" onClick={reset}>
                          Alle tekeningen tonen
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <div className="history-pagination"><button className="secondary" disabled={loading||resultPage===1} onClick={()=>setResultPage(n=>n-1)}>Vorige</button><span>Pagina {resultPage}</span><button className="secondary" disabled={loading||!more} onClick={()=>setResultPage(n=>n+1)}>Volgende</button></div>
                {isSample && (
                  <div className="notice">
                    Ontwikkelversie · Titels, data, rechtbanken, namen en zaken
                    zijn fictieve voorbeeldgegevens en beschrijven niet de
                    afgebeelde personen.
                  </div>
                )}
              </>
            )}
            {page === "tekening" && selected && (
              <>
                <div className="pagehead">
                  <a className="back" href="#beeldbank">
                    ← Terug naar de beeldbank
                  </a>
                </div>
                <div className="detail">
                  <div>
                    <button
                      className="artlarge full"
                      onClick={() => setZoom(true)}
                      aria-label="Tekening vergroten"
                    >
                      <img src={selected.preview} alt={selected.title} />
                    </button>
                    <p className="credit">
                      © Nicole van den Hout · Previewbeeld
                    </p>
                    {selected.isSample !== false && (
                      <div className="notice">
                        De zaakgegevens zijn fictieve voorbeeldgegevens.
                      </div>
                    )}
                    <dl className="infogrid">
                      {[
                        ["Datum zitting", date(selected.date)],
                        ["Rechtbank", selected.court],
                        ["Naam verdachte", selected.suspect],
                        ["Naam advocaat", selected.lawyer],
                        ["Naam zaak", selected.caseName],
                        [
                          "Beeldnummer",
                          selected.key ||
                            "NVH-" + String(selected.id).padStart(4, "0"),
                        ],
                        ...(selected.crimeDate
                          ? [["Datum feit", date(selected.crimeDate)]]
                          : []),
                        ...(selected.crimePlace
                          ? [["Plaats feit", selected.crimePlace]]
                          : []),
                        ...(selected.crimeType
                          ? [["Soort feit", selected.crimeType]]
                          : []),
                        ...(selected.crimeDescription
                          ? [["Omschrijving feit", selected.crimeDescription]]
                          : []),
                        ...(selected.keywords?.length
                          ? [["Trefwoorden", selected.keywords.join(" · ")]]
                          : []),
                      ].map(([k, v]) => (
                        <div key={k}>
                          <dt>{k}</dt>
                          <dd>{v}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                  <div>
                    <div className="eyebrow">Rechtbanktekeningen / Archief</div>
                    <h2>{selected.title}</h2>
                    {selected.isSample !== false ? (
                      <>
                        <p className="muted">
                          Selecteer het gebruiksdoel voor jouw redactie.
                        </p>
                        <PricingPanel
                          key={selected.id}
                          drawingKey={
                            "NVH-" + String(selected.id).padStart(4, "0")
                          }
                        />
                      </>
                    ) : (
                      <div>
                        {selected.downloadAllowed ? (
                          <PricingPanel
                            key={selected.id}
                            drawingKey={String(selected.id)}
                          />
                        ) : (
                          <span>
                            Dit beeld is alleen ter inzage en niet beschikbaar
                            om te downloaden.
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
            {["inloggen", "registreren", "herstellen"].includes(page) && (
              <AuthPanel
                mode={page as "inloggen" | "registreren" | "herstellen"}
              />
            )}
            {accountPages.includes(page) && <AccountWorkspace page={page} drawings={drawings} />}
            {page === "informatie" && (
              <section className="pagehead">
                <div className="eyebrow">Over de beeldbank</div>
                <h2>Een eigen blik op rechtspraak.</h2>
                <p>
                  Met een goedgekeurd account kun je rechtbanktekeningen
                  bekijken. Goedgekeurde redactiemedewerkers kunnen beelden
                  downloaden namens hun bedrijf.
                </p>
                <p>
                  Het tarief wordt bepaald door je bedrijf en het gekozen
                  gebruiksdoel: Online, Print of TV. Binnen dat doel mag
                  hetzelfde bedrijf het beeld herhaaldelijk gebruiken.
                </p>
                <p>
                  Je bevestigt vooraf de downloadafspraak en dat er een factuur
                  wordt gestuurd.
                </p>
                <a href="#beeldbank" className="secondary">
                  Naar de beeldbank →
                </a>
              </section>
            )}
            {page === "tekening" && !selected && (
              <section className="pagehead">
                <h2>{detailLoading?"Tekening laden…":"Tekening niet beschikbaar"}</h2><p role={error?"alert":"status"}>{error|| (detailLoading?"Even geduld…":"Open een zoekresultaat in de beeldbank.")}</p>
                <a href="#beeldbank">Terug naar de beeldbank</a>
              </section>
            )}
          </>
        )}
      </main>
      <SiteFooter/>
      {member && zoom && selected && (
        <dialog
          open
          ref={(el) => {
            if (el && !el.matches(":modal")) {
              el.close();
              el.showModal();
            }
          }}
          onCancel={() => setZoom(false)}
        >
          <button
            className="close"
            onClick={() => setZoom(false)}
            aria-label="Sluiten"
          >
            ×
          </button>
          <img src={selected.preview} alt={selected.title} />
          <p className="credit">© Nicole van den Hout · Previewbeeld</p>
        </dialog>
      )}
    </>
  );
}
