// What to look out for on each famous drive. Written into the app, so the details view
// needs no server and no network. Ids mirror src/data/drives.ts (checked by src/test/highlights.test.ts).
export interface Highlights {
  summary: string;
  /** In the order one meets them on the way. */
  highlights: string[];
  tip: string;
}

export const highlights: Record<string, Highlights> = {
  verdon: {
    summary:
      "The D952 follows the north rim of Europe’s best-known canyon, from the narrow entrance of the gorge to a turquoise lake.",
    highlights: [
      "Point Sublime, the classic balcony over the mouth of the gorge",
      "La Palud-sur-Verdon, the village where the Route des Crêtes loop begins",
      "The first sight of Lac de Sainte-Croix as the road drops towards Moustiers",
    ],
    tip: "In July and August the road fills up by late morning; an early start gives you empty viewpoints.",
  },
  calobra: {
    summary:
      "A road that was drawn to follow the mountain instead of cutting it, twisting from a pass down to the sea.",
    highlights: [
      "The Nus de sa Corbata, where the road loops under itself like the knot of a tie",
      "Long stacks of hairpins across bare limestone, with the sea far below",
      "The squeeze between two rock walls shortly before the bay",
    ],
    tip: "Tour coaches arrive mid-morning. Early or late in the day the bends are yours, shared mostly with cyclists.",
  },
  piana: {
    summary:
      "The D81 threads between red granite towers high above the Gulf of Porto, a World Heritage coast.",
    highlights: [
      "The Gulf of Porto opening below as the road climbs out of the village",
      "The Calanche: rock needles and hollows carved by wind, right at the roadside",
      "Lay-bys where the cliffs fall straight into deep blue water",
    ],
    tip: "The rock glows deepest red in the last hour before sunset. The road is narrow, so expect to wait for buses.",
  },
  furka: {
    summary:
      "A high alpine pass at about 2,430 m, known from the car chase in the Bond film Goldfinger.",
    highlights: [
      "The open climb out of the Urseren valley, beside the old steam railway line",
      "The pass itself, on the watershed between the Reuss and the Rhône",
      "The hairpin at the old Hotel Belvédère, by the Rhône Glacier",
    ],
    tip: "The pass is closed in winter, usually from around October into June. Check that it is open before you go.",
  },
  tarn: {
    summary:
      "A quiet road at river level between cliffs several hundred metres high, through tunnels cut in the rock.",
    highlights: [
      "Les Vignes and the fallen boulders of the Pas de Soucy",
      "Les Détroits, where the canyon is at its narrowest",
      "La Malène and its boatmen, then the stone lanes of Sainte-Énimie",
    ],
    tip: "Mornings are calm and the cliffs are lit from the east. In summer, canoe traffic makes the villages busy by noon.",
  },
  fuji: {
    summary:
      "A toll road that climbs through forest to the 5th Station, about 2,300 m up the side of Mount Fuji.",
    highlights: [
      "Dense woodland on the lower slopes, changing to thinner mountain forest as you climb",
      "Gaps in the trees with views over the lakes at the foot of the mountain",
      "The 5th Station, where the main climbing trail starts",
    ],
    tip: "During the summer climbing season private cars are often not allowed up; check access first. Clear views are most likely early in the day.",
  },
  alpe: {
    summary:
      "The most famous climb of the Tour de France: 21 hairpins in about 14 km, each with a numbered sign.",
    highlights: [
      "Bend 21 comes first: the signs count down as you climb and carry the names of stage winners",
      "The steep opening ramps straight out of Le Bourg-d’Oisans",
      "The church at Huez, the corner Dutch fans fill on race day",
    ],
    tip: "On a bicycle, start early in summer: the lower slopes face the sun. The road is busiest around the Tour in July.",
  },
  paris: {
    summary:
      "The straight, tree-lined avenue of Paris, rising gently from the obelisk to the arch.",
    highlights: [
      "Place de la Concorde and its Egyptian obelisk at the start",
      "The gardens of the lower avenue, with the Grand Palais to the left",
      "The Arc de Triomphe growing ahead until you reach its roundabout",
    ],
    tip: "Traffic is heavy most of the day. Early on a Sunday morning the avenue is at its calmest.",
  },
  bonette: {
    summary:
      "A pass at 2,715 m in the Mercantour, with a loop around the summit that climbs to about 2,800 m.",
    highlights: [
      "The long climb from Jausiers through pasture into bare scree",
      "Old military barracks near the top, left from the fortified border",
      "The ruined Camp des Fourches on the way down to the Tinée valley",
    ],
    tip: "Open only in the snow-free months, roughly June to October. It can be cold and windy at the top even in August.",
  },
  "verdon-north": {
    summary:
      "The same canyon in the other direction: from the lake up along the rim and on to the old town of Castellane.",
    highlights: [
      "The Pont du Galetas, where the river leaves the gorge into Lac de Sainte-Croix",
      "The climb to La Palud-sur-Verdon with the canyon opening on the right",
      "Point Sublime, then the chapel on its rock above Castellane",
    ],
    tip: "Driving in this direction the canyon is on your side of the road. Go early in summer.",
  },
  esterel: {
    summary:
      "The Corniche d’Or: red volcanic rock against a blue sea, on a coast road opened in 1903.",
    highlights: [
      "The bay of Agay with the Esterel hills behind it",
      "The railway viaduct at Anthéor, crossing a small cove",
      "Red headlands and tiny inlets below the road all the way to Le Trayas",
    ],
    tip: "The colours are strongest in low sun, morning or evening. Summer weekends are slow.",
  },
  grimsel: {
    summary:
      "A pass of polished granite and dammed lakes, linking the Rhône valley with the Bernese Oberland.",
    highlights: [
      "The hairpins above Gletsch, looking across to the Furka road and the Rhône Glacier",
      "The Totensee at the top of the pass, about 2,160 m",
      "Lake Grimsel and its dam, then the long descent past more reservoirs to Handegg",
    ],
    tip: "Closed in winter, usually from around October into June. It pairs well with the Furka in one day.",
  },
  amalfi: {
    summary:
      "The SS163 clings to the cliff between two famous towns, with the sea almost always in view.",
    highlights: [
      "Conca dei Marini and the bridge over the narrow Furore fjord",
      "Praiano, spread over its headland",
      "Positano appearing around a bend, its houses stacked up the slope",
    ],
    tip: "The road is very narrow and full of buses in season. Spring, autumn or early morning are far more relaxed.",
  },
  sounion: {
    summary:
      "The last stretch of the Attic coast road, ending at a marble temple on a headland above the Aegean.",
    highlights: [
      "Small coves and fish tavernas along the shore after Palaia Fokaia",
      "The road lifting over low, dry hills with islands on the horizon",
      "The columns of the Temple of Poseidon, built in the 5th century BC",
    ],
    tip: "Arrive about an hour before sunset: this is one of the best-known sunset spots in Greece.",
  },
  bigsur: {
    summary:
      "Highway 1 at its wildest, cut into the Santa Lucia mountains where they fall into the Pacific.",
    highlights: [
      "Point Lobos and the surf-beaten shore of Garrapata",
      "Bixby Creek Bridge, the concrete arch opened in 1932",
      "The rock and lighthouse of Point Sur standing alone off the coast",
    ],
    tip: "Summer mornings are often foggy. Slides close this road from time to time, so check its status before you go.",
  },
  formentor: {
    summary:
      "A narrow road along the spine of Mallorca’s northern cape, out to a lighthouse on the last cliff.",
    highlights: [
      "The Mirador Es Colomer, a viewpoint on cliffs high above the sea",
      "Pine woods around the sheltered beach of Formentor",
      "The final bends and a short tunnel before the lighthouse",
    ],
    tip: "In summer the last part is often closed to private cars during the day, with a shuttle bus instead. Go early or late.",
  },
  stelvio: {
    summary:
      "The highest paved pass of the Eastern Alps at 2,757 m, climbed by a wall of numbered hairpins.",
    highlights: [
      "The forest bends above Trafoi, with the ice of the Ortler group to the left",
      "Franzenshöhe, about halfway, where the whole upper wall comes into view",
      "The last stack of hairpins, the numbers counting down to the top",
    ],
    tip: "Open roughly from late May to early November. Early morning is best: later it fills with motorbikes and cyclists.",
  },
  glockner: {
    summary:
      "Austria’s high alpine toll road, opened in 1935, leading to a view of the country’s highest mountain.",
    highlights: [
      "The climb from Fusch out of meadows into high alpine terrain",
      "Fuscher Törl, a viewpoint with a ring of peaks around it",
      "Kaiser-Franz-Josefs-Höhe, above the Pasterze glacier and facing the Grossglockner",
    ],
    tip: "A toll road, open from about May to early November and only in daytime. Marmots are easy to spot near the top.",
  },
  transfagarasan: {
    summary:
      "A mountain road built in the early 1970s across the Făgăraș range, the highest of the Carpathians.",
    highlights: [
      "The steady forest climb from the plain",
      "Bâlea waterfall, where the trees end",
      "The famous serpentines in an open glacial valley, up to Bâlea Lake at about 2,030 m",
    ],
    tip: "The high section is usually open only from about July to October. On weekdays it is much quieter.",
  },
  goldengate: {
    summary:
      "From the brick fort under the bridge, across its full span, to the classic viewpoint on the far side.",
    highlights: [
      "Fort Point, a Civil War era fort tucked beneath the southern end",
      "The two towers in International Orange, on a bridge opened in 1937",
      "The Marin Headlands, looking back at the bridge with the city behind it",
    ],
    tip: "Fog often covers the bridge on summer mornings and evenings. Autumn has the clearest days.",
  },
  riviera: {
    summary:
      "The seaside avenue south of Athens: beaches, marinas and pine-covered headlands on the Saronic Gulf.",
    highlights: [
      "The palm-lined seafront of Glyfada",
      "The beaches of Voula and the pine peninsula of Kavouri",
      "The sheltered bay of Vouliagmeni, near its thermal lake",
    ],
    tip: "Summer weekends bring beach traffic. Late afternoon on a weekday is easy, with the sun over the water.",
  },
  tokyo: {
    summary:
      "A short city drive between two red landmarks, past the moats of the Imperial Palace.",
    highlights: [
      "The restored red-brick front of Tokyo Station, first opened in 1914",
      "The office towers of Marunouchi and the palace moats near Hibiya",
      "Tokyo Tower, 333 m of red and white steel from 1958",
    ],
    tip: "After dark the tower is lit and the streets are quieter. Traffic keeps to the left here.",
  },
};
