// Numeri della vista Social (dashboard, 01/12/2026): imbuto, Instagram, TikTok, YouTube, classifica, andamento.
// Valori attesi calcolati a mano dalle righe qui sotto. Ora: 01/12/2026 12:00 Roma (11:00 UTC).
import { describe, expect, it } from "vitest";
import { socialDetail, parsePaesi, romeDay, romeMs, type SocialInput } from "../src/social-detail";

const NOW = Date.UTC(2026, 11, 1, 11, 0);           // 01/12 12:00 Roma
const at = (d: string, h = 12) => romeMs(`${d} ${String(h).padStart(2, "0")}:00`);
const ig = (id: string, d: string, views: number, salti: number | null, extra = {}) =>
  ({ id, ts_roma: `${d} 18:00`, testo: "ig " + id, views, reach: views, media_s: 5, salti_pct: salti, tenuta_pct: 40, condivisioni: 1, cover: `log/covers/${id}.jpg`, ...extra });
const tk = (id: string, d: string, views: number, extra = {}) =>
  ({ id, ts_roma: `${d} 20:00`, testo: "tk " + id, durata_s: 20, views, media_s: 5, ricerca_pct: 10, perte_pct: 80, cover: `log/covers/${id}.jpg`, ...extra });
const row = (platform: string, item: string, d: string, h: number, views: number) =>
  ({ ts: at(d, h), platform, item, title: "yt " + item, views, likes: 0, comments: 0 });
const hit = (sid: string, kind: string, d: string, h: number, src: string, country: string) =>
  ({ ts: at(d, h), kind, ref: "", src, arch: kind === "download" ? "apple-silicon" : "", sid, country });
const step = (device: string, s: string, d: string, country = "US") => ({ device, step: s, secs: 1, ts: at(d), os: "macos", country });

const base = (): SocialInput => ({
  metricool: { letto: "2026-12-01T09:00:00+01:00", instagram: [], tiktok: [] },
  paesi: [], social: [], hits: [], firstRun: [], orders: [], calendar: [],
});

describe("ora di Roma", () => {
  it("il giorno di Roma non è quello UTC dopo le 23:00 UTC", () => {
    expect(romeDay(Date.UTC(2026, 10, 30, 23, 30))).toBe("2026-12-01");
  });
  it("ts_roma senza offset si legge come ora di Roma, anche in estate", () => {
    expect(romeMs("2026-12-01 10:00")).toBe(Date.UTC(2026, 11, 1, 9, 0));
    expect(romeMs("2026-07-01T10:00")).toBe(Date.UTC(2026, 6, 1, 8, 0));
    expect(romeMs("2026-12-01T09:03:04+01:00")).toBe(Date.UTC(2026, 11, 1, 8, 3, 4));
  });
});

describe("paesi.csv", () => {
  it("usa_pct vuoto è sconosciuto, non zero", () => {
    const p = parsePaesi("data,id,piattaforma,views,paese1,pct1,paese2,pct2,paese3,pct3,usa_pct,nota\n2026-12-01,7714,tiktok,727,Italia,77.5,Regno Unito,6.7,Germania,2.5,2.2,\n2026-12-01,7713,tiktok,691,Italia,50.9,,,,,,nota, con virgola\n");
    expect(p).toEqual([
      { data: "2026-12-01", id: "7714", piattaforma: "tiktok", views: 727, paesi: [["Italia", 77.5], ["Regno Unito", 6.7], ["Germania", 2.5]], usa_pct: 2.2 },
      { data: "2026-12-01", id: "7713", piattaforma: "tiktok", views: 691, paesi: [["Italia", 50.9]], usa_pct: null },
    ]);
  });
  it("file vuoto o solo intestazione: nessuna riga", () => {
    expect(parsePaesi("")).toEqual([]);
    expect(parsePaesi("data,id\n")).toEqual([]);
  });
});

describe("imbuto", () => {
  it("oggi e 7 giorni, Italia esclusa da sito e app, fonti per nome", () => {
    const x = base();
    x.hits = [
      hit("a", "view", "2026-12-01", 9, "tiktok_bio", "US"), hit("a", "download", "2026-12-01", 9, "tiktok_bio", "US"),
      hit("b", "view", "2026-11-28", 9, "instagram", "DE"),
      hit("c", "view", "2026-12-01", 10, "tiktok_bio", "IT"), hit("c", "download", "2026-12-01", 10, "tiktok_bio", "IT"),  // Italia: fuori
      hit("d", "view", "2026-11-20", 9, "", "US"),                                                                       // oltre 7 giorni
    ];
    x.firstRun = [step("m1", "launch", "2026-12-01"), step("m1", "buy_click", "2026-12-01"), step("m2", "launch", "2026-11-27"),
      step("m3", "launch", "2026-12-01", "IT"), step("m1", "launch", "2026-12-01")];
    x.orders = [{ ts: at("2026-12-01", 8), number: 1, cents: 1000, discount: 0, currency: "EUR", email: "a", state: "pagato" },
      { ts: at("2026-11-29"), number: 2, cents: 1000, discount: 0, currency: "EUR", email: "b", state: "pagato" },
      { ts: at("2026-12-01", 9), number: 3, cents: 1000, discount: 0, currency: "EUR", email: "c", state: "rimborsato" }];
    // views: tiktok v1 letto il 29/11 (100, prima lettura della piattaforma = base, 0), il 30/11 (160), oggi (200)
    x.social = [row("tiktok", "v1", "2026-11-29", 9, 100), row("tiktok", "v1", "2026-11-30", 9, 160), row("tiktok", "v1", "2026-12-01", 9, 200)];
    const f = socialDetail(x, NOW).funnel;
    expect(f.today).toEqual({ views: 40, visits: 1, bySource: [["TikTok", 1]], downloads: 1, opens: 1, buy: 1, sales: 1 });
    expect(f.week).toEqual({ views: 100, visits: 2, bySource: [["Instagram", 1], ["TikTok", 1]], downloads: 1, opens: 2, buy: 1, sales: 2 });
  });
  it("obiettivo: vendite di dicembre su 100, quante al giorno servono fino al 31/12", () => {
    const x = base();
    x.orders = [{ ts: at("2026-12-01", 8), number: 1, cents: 1000, discount: 0, currency: "EUR", email: "a", state: "pagato" },
      { ts: at("2026-11-30", 8), number: 2, cents: 1000, discount: 0, currency: "EUR", email: "b", state: "pagato" }];
    // 31 giorni da oggi al 31/12 compresi, mancano 99 vendite: 99/31 = 3,19 -> 4 al giorno
    expect(socialDetail(x, NOW).goal).toEqual({ target: 100, by: "2026-12-31", sales: 1, daysLeft: 31, perDay: 4 });
  });
  it("vendite non leggibili: null, non zero", () => {
    const x = base(); x.orders = null;
    expect(socialDetail(x, NOW).goal.sales).toBeNull();
    expect(socialDetail(x, NOW).funnel.today.sales).toBeNull();
  });
});

describe("Instagram", () => {
  it("valori 0-100 come arrivano; reel senza salti (meno di un giorno) fuori dal grafico ma contati", () => {
    const x = base();
    x.metricool!.instagram = [ig("A", "2026-11-30", 900, 40), ig("B", "2026-11-29", 300, 62, { tenuta_pct: null }), ig("C", "2026-12-01", 2, null, { tenuta_pct: null, reach: null })];
    const i = socialDetail(x, NOW).instagram;
    expect(i.line).toBe(48);
    expect(i.points.map((p) => [p.id, p.salti, p.views, p.tenuta])).toEqual([["A", 40, 900, 40], ["B", 62, 300, null]]);
    expect(i.pending).toBe(1);
  });
  it("distribuzione dei salti a fasce di 10 punti", () => {
    const x = base();
    x.metricool!.instagram = [ig("A", "2026-11-30", 1, 40), ig("B", "2026-11-29", 1, 48), ig("C", "2026-11-29", 1, 100), ig("D", "2026-11-29", 1, 51)];
    const h = socialDetail(x, NOW).instagram.hist;
    expect(h).toHaveLength(10);
    expect(h.map((b) => b.n)).toEqual([0, 0, 0, 0, 2, 1, 0, 0, 0, 1]);
    expect(h[4]).toEqual({ from: 40, to: 50, n: 2 });
  });
  it("copertina nella cartella log e collegamento al calendario con lo shortcode", () => {
    const x = base();
    x.metricool!.instagram = [ig("4042_1", "2026-11-30", 9, 50, { shortcode: "DgZg", link: "https://www.instagram.com/reel/DgZg/", cover: "covers/4042_1.jpg" }), ig("B", "2026-11-30", 9, 50, { cover: null })];
    x.calendar = [{ id: "c1", title: "Hook IG", tipo: "notch", notes: "uscito: https://www.instagram.com/reel/DgZg/?utm_source=x" }];
    const p = socialDetail(x, NOW).instagram.points;
    expect(p[0]).toMatchObject({ cover: "log/covers/4042_1.jpg", hook: "Hook IG", tipo: "notch", cal: "c1" });
    expect(p[1].cover).toBe("");
  });
});

describe("TikTok", () => {
  it("quota guardata e fonti, altro = il resto", () => {
    const x = base();
    x.metricool!.tiktok = [tk("1", "2026-11-30", 500, { media_s: 8, durata_s: 20, ricerca_pct: 0.6, perte_pct: 80, testo: null })];
    const t = socialDetail(x, NOW).tiktok;
    expect(t.videos[0]).toMatchObject({ id: "1", views: 500, watched: 40, ricerca: 0.6, perte: 80, altro: 19.4, testo: "" });
    expect(t.watchLine).toBe(4);
  });
  it("Italia e USA per giorno, pesati sulle views; USA sconosciuto non pesa", () => {
    const x = base();
    x.paesi = parsePaesi("data,id,piattaforma,views,paese1,pct1,paese2,pct2,paese3,pct3,usa_pct,nota\n2026-12-01,1,tiktok,100,Italia,80,,,,,10,\n2026-12-01,2,tiktok,300,Italia,40,,,,,,\n2026-12-01,9,youtube,50,USA,30,,,,,30,\n");
    // Italia: (80*100 + 40*300) / 400 = 50; USA: solo il video 1 = 10
    expect(socialDetail(x, NOW).tiktok.countries).toEqual([{ day: "2026-12-01", it: 50, us: 10, videos: 2 }]);
  });
});

describe("YouTube dalla tabella social", () => {
  it("ultima lettura di ogni video, mai la somma delle letture", () => {
    const x = base();
    x.social = [row("youtube-shorts", "y1", "2026-11-29", 9, 10), row("youtube-shorts", "y1", "2026-11-30", 9, 30), row("youtube-shorts", "y2", "2026-11-30", 9, 5)];
    x.paesi = parsePaesi("data,id,piattaforma,views,paese1,pct1,paese2,pct2,paese3,pct3,usa_pct,nota\n2026-12-01,y1,youtube,30,USA,40,Italia,20,,,40,\n");
    const y = socialDetail(x, NOW).youtube.videos;
    expect(y.map((v) => [v.id, v.views])).toEqual([["y1", 30], ["y2", 5]]);
    expect(y[0].countries).toEqual([["USA", 40], ["Italia", 20]]);
    expect(y[1].countries).toEqual([]);
  });
});

describe("classifica della settimana", () => {
  it("views su mediana della piattaforma, solo i video di almeno 3 giorni; i più giovani in corso", () => {
    const x = base();
    x.metricool!.tiktok = [tk("t1", "2026-11-27", 1000), tk("t2", "2026-11-26", 100), tk("t3", "2026-11-25", 400), tk("t4", "2026-11-30", 2000), tk("t5", "2026-11-10", 50)];
    x.metricool!.instagram = [ig("i1", "2026-11-27", 300, 50), ig("i2", "2026-11-27", 100, 50)];
    x.calendar = [{ id: "cal-t1", title: "Hook di t1", tipo: "tutorial", notes: "https://www.tiktok.com/@liner_fm/video/t1" }];
    const r = socialDetail(x, NOW).ranking;
    // mediana TikTok su tutti i suoi video (50,100,400,1000,2000) = 400; Instagram (100,300) = 200
    // nella settimana e maturi: t1 2,5 · i1 1,5 · t3 1 · i2 0,5 · t2 0,25 ; t4 ha 1 giorno: in corso; t5 fuori settimana
    // 5 maturi: i migliori sono la metà alta (3), i peggiori il resto (2), mai lo stesso video in tutte e due
    expect(r.best.map((v) => [v.id, v.score])).toEqual([["t1", 2.5], ["i1", 1.5], ["t3", 1]]);
    expect(r.worst.map((v) => v.id)).toEqual(["t2", "i2"]);
    expect(r.young.map((v) => [v.id, v.score])).toEqual([["t4", 5]]);
    expect(r.best[0]).toMatchObject({ platform: "tiktok", tipo: "tutorial", hook: "Hook di t1" });
    expect(r.best[1]).toMatchObject({ tipo: null, hook: null });
  });
});

describe("confronto per tipo", () => {
  it("mediana delle views rispetto alla mediana della piattaforma, per tipo; senza tipo a parte", () => {
    const x = base();
    x.metricool!.tiktok = [tk("t1", "2026-11-27", 1000), tk("t2", "2026-11-26", 100), tk("t3", "2026-11-25", 400)];
    x.calendar = [{ id: "a", title: "A", tipo: "tutorial", notes: "https://www.tiktok.com/@liner_fm/video/t1 https://www.tiktok.com/@liner_fm/video/t3" }];
    // mediana TikTok 400: t1 2,5 · t3 1 -> tutorial mediana 1,75 ; t2 0,25 senza tipo
    expect(socialDetail(x, NOW).byType).toEqual([{ tipo: "tutorial", videos: 2, score: 1.75 }, { tipo: null, videos: 1, score: 0.25 }]);
  });
  it("i video usciti da meno di 3 giorni non entrano nel punteggio per tipo (in classifica sono \"too new to judge\")", () => {
    const x = base();
    x.metricool!.tiktok = [tk("t1", "2026-11-27", 1000), tk("t2", "2026-11-26", 100), tk("t3", "2026-11-25", 400), tk("t4", "2026-11-30", 5000)];
    x.calendar = [{ id: "a", title: "A", tipo: "tutorial", notes: "https://www.tiktok.com/@liner_fm/video/t1 https://www.tiktok.com/@liner_fm/video/t3 https://www.tiktok.com/@liner_fm/video/t4" }];
    // mediana TikTok su tutti 700: t1 1,43 · t3 0,57 -> tutorial 1 ; t4 (1 giorno) fuori ; t2 0,14
    expect(socialDetail(x, NOW).byType).toEqual([{ tipo: "tutorial", videos: 2, score: 1 }, { tipo: null, videos: 1, score: 0.14 }]);
  });
});

describe("prova A/B dal calendario", () => {
  it("per prova e corpo: le varianti con data, stato e numeri del post se già uscito", () => {
    const x = base();
    x.metricool!.instagram = [ig("9_1", "2026-12-02", 300, 44, { shortcode: "AAA", link: "https://www.instagram.com/reel/AAA/" })];
    x.metricool!.tiktok = [tk("555", "2026-12-02", 700, { media_s: 3 })];
    x.calendar = [
      { id: "o1", title: "r1", date: "2026-12-02", time: "18:00", status: "pubblicato", ab: { corpo: "r1", variante: "originale", prova: "inquadratura-01-12" },
        notes: "https://www.instagram.com/reel/AAA/ https://www.tiktok.com/@liner_fm/video/555" },
      { id: "c1", title: "r1 crop", date: "2026-12-04", time: "18:00", status: "pronto", ab: { corpo: "r1", variante: "ritaglio", prova: "inquadratura-01-12" } },
      { id: "z", title: "no ab", status: "pronto" },
    ];
    expect(socialDetail(x, NOW).ab).toEqual([{ prova: "inquadratura-01-12", corpi: [{ corpo: "r1", varianti: [
      { variante: "originale", id: "o1", date: "2026-12-02", time: "18:00", status: "pubblicato", ig: { views: 300, salti: 44 }, tk: { views: 700, media_s: 3 } },
      { variante: "ritaglio", id: "c1", date: "2026-12-04", time: "18:00", status: "pronto", ig: null, tk: null },
    ] }] }]);
  });
});

describe("andamento", () => {
  it("views al giorno dalle differenze, prima lettura del video contata, base della piattaforma no, mai negativi", () => {
    const x = base();
    x.social = [
      row("tiktok", "v1", "2026-11-28", 9, 100),   // primo giorno della piattaforma: base, 0
      row("tiktok", "v1", "2026-11-29", 9, 150),   // +50
      row("tiktok", "v2", "2026-11-29", 10, 30),   // video nuovo dopo la base: +30
      row("tiktok", "v1", "2026-11-30", 9, 140),   // calo di lettura: 0
      row("tiktok", "v1", "2026-12-01", 9, 170),   // +20 da 150 (il massimo visto), non +30 da 140
    ];
    const t = socialDetail(x, NOW).trend.find((p) => p.platform === "tiktok")!;
    expect(t.days).toHaveLength(30);
    expect(t.days.slice(-4).map((d) => d.views)).toEqual([0, 80, 0, 20]);
    // media mobile su 7 giorni (tutti i giorni prima sono 0): (0+80+0+20)/7
    expect(t.days.at(-1)!.avg7).toBeCloseTo(100 / 7, 5);
  });
  it("nessun dato: piattaforme vuote, niente errori", () => {
    const x = base(); x.metricool = null;
    const s = socialDetail(x, NOW);
    expect(s.read.metricool).toBeNull();
    expect(s.instagram.points).toEqual([]);
    expect(s.tiktok.videos).toEqual([]);
    expect(s.trend).toEqual([]);
    expect(s.ranking).toEqual({ best: [], worst: [], young: [] });
    expect([s.ab, s.byType, s.instagram.pending]).toEqual([[], [], 0]);
  });
});

it("summarizes social traffic and watch time, without treating missing readings as zero", () => {
  const x = base();
  x.metricool!.instagram = [ig("A","2026-11-25",123,40,{media_s:3}),ig("B","2026-11-26",456,31,{media_s:7}),ig("C","2026-11-27",100,40,{media_s:null})];
  x.hits = [hit("1","view","2026-11-30",9,"tiktok_bio","IT"),hit("2","view","2026-11-30",9,"google","US")];
  x.social = [row("instagram","A","2026-11-28",9,100),row("instagram","A","2026-11-30",9,140)];
  const [insta,tiktok,youtube] = socialDetail(x,NOW).platforms;
  expect(insta).toMatchObject({views30:40,watchSeconds:5,watchSample:2,websiteVisits:0});
  expect(insta.series.find((p)=>p.day==="2026-11-29")?.views).toBeNull();
  expect(tiktok).toMatchObject({websiteVisits:1,views30:null});
  expect(youtube).toMatchObject({watchSeconds:null,watchSample:0});
});

it("puts watch time on the post publication day and keeps missing platforms empty", () => {
  const x = base();
  x.metricool!.instagram = [ig("A","2026-11-25",123,40,{media_s:3}),ig("B","2026-11-25",456,31,{media_s:7}),ig("C","2026-11-26",100,40,{media_s:8})];
  x.metricool!.tiktok = [tk("D","2026-11-25",800,{media_s:4})];
  const [insta,tiktok,youtube] = socialDetail(x,NOW).platforms;
  expect(insta.watchSeries.find((p)=>p.day==="2026-11-25")).toEqual({day:"2026-11-25",seconds:5,sample:2,avg7:5});
  expect(insta.watchSeries.find((p)=>p.day==="2026-11-26")).toEqual({day:"2026-11-26",seconds:8,sample:1,avg7:6});
  expect(tiktok.watchSeries.find((p)=>p.day==="2026-11-25")?.seconds).toBe(4);
  expect(youtube.watchSeries.every((p)=>p.seconds===null && p.avg7===null)).toBe(true);
});

it("reports YouTube Studio watch times and the original reporting period", () => {
  const x = base();
  x.youtubeWatch = {from:"2026-11-07",through:"2026-11-30",posts:[{day:"2026-11-22",seconds:11},{day:"2026-11-22",seconds:15}]};
  const youtube = socialDetail(x,NOW).platforms[2];
  expect(youtube).toMatchObject({watchSeconds:13,watchSample:2,watchWindow:{from:"2026-11-07",through:"2026-11-30"}});
  expect(youtube.watchSeries.find(p=>p.day==="2026-11-22")?.seconds).toBe(13);
});
