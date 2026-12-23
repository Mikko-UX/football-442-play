'use strict';
/* Sarjat, seurat, värit ja pelaajat. HUOM: tiedot on koottu käsin (kausi 2025/26), joten ne voivat olla vanhentuneita.
   Muoto: [seura, väri, 'MV|puolustajat|keskikenttä|hyökkääjät'] – jos pelaajia ei ole, kortit säilyttävät alkuperäiset nimensä. */
const LEAGUES = [
  { id: 'pl', n: 'Premier League', clubs: Object.keys(PL_SQUADS).map(k => [k, CLUB_COLOR[k], PL_SQUADS[k]]) },
  { id: 'laliga', n: 'La Liga', clubs: [
    ['Alavés', 'royal', 'Sivera|Tenaglia,Abqar,Mouriño,Manu Sánchez|Blanco,Guridi,Ibáñez,Martín|Boyé,Kike García'],
    ['Athletic Club', 'red', 'Unai Simón|De Marcos,Vivian,Paredes,Yuri|Jauregizar,Galarreta,Sancet,Berenguer|Nico Williams,Guruzeta'],
    ['Atlético Madrid', 'red', 'Oblak|Molina,Giménez,Le Normand,Ruggeri|De Paul,Koke,Barrios,Llorente|Griezmann,Sørloth'],
    ['Barcelona', 'claret', 'Joan García|Koundé,Cubarsí,Araújo,Balde|Pedri,De Jong,Olmo,Fermín|Yamal,Lewandowski'],
    ['Celta Vigo', 'sky', 'Radu|Mingueza,Starfelt,Marcos Alonso,Carreira|Beltrán,Moriba,Sotelo,Swedberg|Aspas,Borja Iglesias'],
    ['Elche', 'green', ''], ['Espanyol', 'royal', ''], ['Getafe', 'royal', ''], ['Girona', 'red', ''], ['Levante', 'red', ''],
    ['Mallorca', 'red', ''], ['Osasuna', 'red', ''], ['Rayo Vallecano', 'red', ''],
    ['Real Betis', 'green', 'Vicente|Bellerín,Natan,Bartra,Perraud|Fornals,Lo Celso,Amrabat,Antony|Abde,Bakambu'],
    ['Real Madrid', 'white', 'Courtois|Carvajal,Militão,Rüdiger,Alaba|Valverde,Tchouaméni,Bellingham,Camavinga|Mbappé,Vinícius'],
    ['Real Oviedo', 'royal', ''],
    ['Real Sociedad', 'royal', 'Remiro|Traoré,Zubeldia,Aritz Elustondo,Aihen|Zubimendi,Turrientes,Brais Méndez,Kubo|Oyarzabal,Barrenetxea'],
    ['Sevilla', 'white', ''],
    ['Valencia', 'white', 'Dimitrievski|Foulquier,Tárrega,Copete,Gayà|Guerra,Pepelu,Almeida,Rioja|Hugo Duro,Sadiq'],
    ['Villarreal', 'yellow', 'Luiz Júnior|Mourinho,Foyth,Veiga,Cardona|Parejo,Comesaña,Gueye,Pino|Mikautadze,Oluwaseyi'],
  ] },
  { id: 'bl', n: 'Bundesliga', clubs: [
    ['Augsburg', 'red', 'Dahmen|Gouweleeuw,Giannoulis,Uduokhai,Zesiger|Rieder,Massengo,Jakić,Claude-Maurice|Demirović,Tietz'],
    ['Bayer Leverkusen', 'red', 'Flekken|Tapsoba,Hincapié,Quansah,Grimaldo|Xhaka,Andrich,García,Poku|Schick,Kofane'],
    ['Bayern München', 'red', 'Neuer|Upamecano,Tah,Davies,Stanišić|Kimmich,Goretzka,Olise,Musiala|Kane,Díaz'],
    ['Borussia Dortmund', 'yellow', 'Kobel|Schlotterbeck,Anton,Ryerson,Süle|Brandt,Can,Sabitzer,Beier|Guirassy,Adeyemi'],
    ['Borussia Mönchengladbach', 'green', 'Nicolas|Elvedi,Friedrich,Scally,Netz|Reitz,Weigl,Sander,Honorat|Kleindienst,Machino'],
    ['Eintracht Frankfurt', 'black', 'Trapp|Koch,Theate,Brown,Collins|Skhiri,Larsson,Götze,Chaibi|Burkardt,Uzun'],
    ['FC Köln', 'red', 'Schwäbe|Hübers,Schmitz,Chabot,Paqarada|Martel,Maina,Kaminski,Ljubicic|Lemperle,Waldschmidt'],
    ['Freiburg', 'red', 'Atubolu|Ginter,Lienhart,Kübler,Günter|Höfler,Eggestein,Doan,Manzambi|Grifo,Gregoritsch'],
    ['Hamburger SV', 'royal', 'Heuer Fernandes|Vuskovic,Schonlau,Capaldo,Muheim|Reis,Meffert,Remberg,Elfadli|Königsdörffer,Glatzel'],
    ['Heidenheim', 'red', 'Müller|Mainka,Siersleben,Traoré,Föhrenbach|Schöppner,Beste,Pieringer,Conteh|Kühlwetter,Dinkçi'],
    ['Hoffenheim', 'royal', 'Baumann|Hranáč,Kabak,Coufal,Jurásek|Prömel,Stach,Burger,Bülter|Kramarić,Asllani'],
    ['Mainz 05', 'red', 'Zentner|Hanche-Olsen,Caci,Bell,Mwene|Sano,Amiri,Lee,Nebel|Burkardt,Weiper'],
    ['RB Leipzig', 'red', 'Gulácsi|Orban,Lukeba,Geertruida,Raum|Haidara,Schlager,Simons,Xavi Simons|Openda,Šeško'],
    ['St. Pauli', 'black', 'Vasilj|Smith,Wahl,Mets,Saliakas|Irvine,Metcalfe,Sands,Oppie|Pereira Lage,Guilavogui'],
    ['Union Berlin', 'red', 'Rønnow|Doekhi,Leite,Juranović,Roussillon|Khedira,Haberer,Rothe,Tousart|Ilić,Burke'],
    ['VfB Stuttgart', 'white', 'Nübel|Mittelstädt,Chabot,Rouault,Stergiou|Karazor,Stiller,Millot,Führich|Undav,Nartey'],
    ['Werder Bremen', 'green', 'Backhaus|Pieper,Friedl,Stark,Jung|Lynen,Stage,Bittencourt,Ducksch|Burke,Grüll'],
    ['VfL Wolfsburg', 'green', 'Grabara|Vavro,Bornauw,Maehle,Fischer|Svanberg,Arnold,Wimmer,Majer|Wind,Amoura'],
  ] },
  { id: 'seriea', n: 'Serie A', clubs: [
    ['Atalanta', 'royal', 'Carnesecchi|Djimsiti,Hien,Kolašinac,Zappacosta|De Roon,Éderson,Pašalić,Samardžić|Lookman,Scamacca'],
    ['Bologna', 'claret', 'Skorupski|Beukema,Lucumí,Miranda,De Silvestri|Freuler,Ferguson,Fabbian,Orsolini|Castro,Dallinga'],
    ['Cagliari', 'red', 'Caprile|Mina,Zappa,Luperto,Obert|Adopo,Prati,Deiola,Gaetano|Piccoli,Esposito'],
    ['Como', 'sky', 'Butez|Kempf,Diego Carlos,Smolčić,Moreno|Da Cunha,Perrone,Nico Paz,Caqueret|Douvikas,Cutrone'],
    ['Cremonese', 'red', 'Audero|Bianchetti,Baschirotto,Terracciano,Barbieri|Payero,Vandeputte,Bondo,Zerbin|Vardy,Bonazzoli'],
    ['Fiorentina', 'claret', 'De Gea|Pongračić,Comuzzo,Gosens,Dodô|Mandragora,Fagioli,Cataldi,Fazzini|Kean,Gudmundsson'],
    ['Genoa', 'red', 'Leali|Vásquez,Marcandalli,De Winter,Martín|Frendrup,Malinovskyi,Masini,Ellertsson|Vitinha,Ekuban'],
    ['Hellas Verona', 'yellow', 'Montipò|Frese,Nelsson,Valentini,Bradarić|Belahyane,Serdar,Harroui,Bernede|Giovane,Mosquera'],
    ['Inter', 'royal', 'Sommer|Pavard,Acerbi,Bastoni,Dumfries|Barella,Çalhanoğlu,Mkhitaryan,Dimarco|Lautaro,Thuram'],
    ['Juventus', 'black', 'Di Gregorio|Bremer,Kelly,Gatti,Cambiaso|Locatelli,Thuram,McKennie,Conceição|Yıldız,David'],
    ['Lazio', 'sky', 'Provedel|Gila,Romagnoli,Marušić,Nuno Tavares|Guendouzi,Rovella,Cataldi,Zaccagni|Castellanos,Noslin'],
    ['Lecce', 'yellow', 'Falcone|Gaspar,Danilo Veiga,Gallo,Tiago Gabriel|Coulibaly,Ramadani,Berisha,Pierotti|Štulić,Krstović'],
    ['Milan', 'red', 'Maignan|Tomori,Pavlović,Gabbia,Estupiñán|Fofana,Modrić,Rabiot,Loftus-Cheek|Leão,Giménez'],
    ['Napoli', 'sky', 'Milinković-Savić|Di Lorenzo,Rrahmani,Buongiorno,Spinazzola|Lobotka,McTominay,Anguissa,De Bruyne|Højlund,Lukaku'],
    ['Parma', 'yellow', 'Suzuki|Delprato,Troilo,Balogh,Valeri|Keita,Sohm,Bernabé,Estévez|Pellegrino,Bonny'],
    ['Pisa', 'black', 'Semper|Calabresi,Canestrelli,Caracciolo,Angori|Marin,Piccinini,Aebischer,Tramoni|Meister,Moreo'],
    ['Roma', 'claret', 'Svilar|Mancini,Ndicka,Hermoso,Celik|Koné,Cristante,Pellegrini,El Aynaoui|Soulé,Dovbyk'],
    ['Sassuolo', 'green', 'Muric|Walukiewicz,Idzes,Romagna,Doig|Matić,Thorstvedt,Lipani,Volpato|Berardi,Pinamonti'],
    ['Torino', 'claret', 'Paleari|Coco,Maripán,Ismajli,Lazaro|Ilić,Casadei,Asllani,Vlašić|Adams,Simeone'],
    ['Udinese', 'black', 'Okoye|Kristensen,Solet,Kabasele,Ehizibue|Karlström,Atta,Zarraga,Ekkelenkamp|Davis,Bravo'],
  ] },
  { id: 'ligue1', n: 'Ligue 1', clubs: [
    ['Angers', 'black', ''], ['Auxerre', 'royal', ''], ['Brest', 'red', ''], ['Le Havre', 'sky', ''], ['Lens', 'red', ''],
    ['Lille', 'red', 'Chevalier|Meunier,Diakité,Mandi,Ismaily|André,Bouaddi,Gomes,Mukau|David,Fernández-Pardo'],
    ['Lorient', 'orange', ''],
    ['Lyon', 'royal', 'Greif|Tagliafico,Mata,Niakhaté,Maitland-Niles|Tolisso,Veretout,Tessmann,Cherki|Lacazette,Fofana'],
    ['Marseille', 'sky', 'Rulli|Pavard,Balerdi,Mbemba,Medina|Højbjerg,Rongier,O\u2019Riley,Paixão|Greenwood,Aubameyang'],
    ['Metz', 'claret', ''],
    ['Monaco', 'red', 'Köhn|Singo,Salisu,Kehrer,Caio Henrique|Zakaria,Camara,Golovin,Akliouche|Ben Seghir,Embolo'],
    ['Nantes', 'yellow', ''], ['Nice', 'black', ''], ['Paris FC', 'royal', ''],
    ['Paris Saint-Germain', 'navy', 'Safonov|Hakimi,Marquinhos,Pacho,Nuno Mendes|Vitinha,Neves,Zaïre-Emery,Fabián|Dembélé,Doué'],
    ['Rennes', 'red', ''], ['Strasbourg', 'royal', ''], ['Toulouse', 'claret', ''],
  ] },
  { id: 'ere', n: 'Eredivisie', clubs: [
    ['Ajax', 'red', 'Pasveer|Rensch,Baas,Hato,Wijndal|Henderson,Taylor,Klaassen,Mannsverk|Weghorst,Godts'],
    ['AZ', 'red', ''], ['Excelsior', 'red', ''],
    ['Feyenoord', 'red', 'Wellenreuther|Hancko,Trauner,Read,Nieuwkoop|Hwang,Moder,Milambo,Stengs|Ueda,Gimenez'],
    ['Fortuna Sittard', 'yellow', ''], ['Go Ahead Eagles', 'yellow', ''], ['Groningen', 'green', ''], ['Heerenveen', 'royal', ''],
    ['Heracles', 'black', ''], ['NAC Breda', 'yellow', ''], ['NEC', 'green', ''], ['PEC Zwolle', 'royal', ''],
    ['PSV', 'red', 'Benítez|Mauro Júnior,Boscagli,Salah-Eddine,Dest|Veerman,Saibari,Schouten,Til|Perišić,Pepi'],
    ['Sparta Rotterdam', 'red', ''], ['Telstar', 'white', ''], ['Twente', 'red', ''], ['Utrecht', 'red', ''], ['Volendam', 'orange', ''],
  ] },
  { id: 'allsv', n: 'Allsvenskan (Ruotsi)', clubs: [
    ['AIK', 'black', ''], ['Brommapojkarna', 'red', ''], ['Degerfors', 'red', ''], ['Djurgården', 'royal', ''], ['Elfsborg', 'yellow', ''],
    ['GAIS', 'green', ''], ['Halmstad', 'royal', ''], ['Hammarby', 'green', ''], ['Häcken', 'yellow', ''], ['IFK Göteborg', 'royal', ''],
    ['IFK Norrköping', 'white', ''], ['Kalmar', 'red', ''], ['Malmö FF', 'sky', ''], ['Mjällby', 'yellow', ''], ['Sirius', 'royal', ''], ['Västerås', 'black', ''],
  ] },
  { id: 'dk', n: 'Superliga (Tanska)', clubs: [
    ['AaB', 'red', ''], ['AGF', 'white', ''], ['Brøndby', 'yellow', ''], ['FC Fredericia', 'red', ''], ['FC København', 'white', ''],
    ['Midtjylland', 'black', ''], ['Nordsjælland', 'red', ''], ['Randers', 'royal', ''], ['Silkeborg', 'royal', ''],
    ['Sønderjyske', 'royal', ''], ['Vejle', 'red', ''], ['Viborg', 'green', ''],
  ] },
  { id: 'vl', n: 'Veikkausliiga (Suomi)', clubs: [
    ['AC Oulu', 'yellow', ''], ['FC Haka', 'green', ''], ['FC Lahti', 'white', ''], ['Gnistan', 'royal', ''], ['HJK', 'royal', ''],
    ['IFK Mariehamn', 'green', ''], ['Ilves', 'yellow', ''], ['Inter Turku', 'black', ''], ['KTP', 'royal', ''], ['KuPS', 'yellow', ''],
    ['SJK', 'red', ''], ['VPS', 'sky', ''],
  ] },
];
function parseSq(s) {
  if (!s) return null; if (typeof s === 'object') return s;
  const [g, d, m, f] = s.split('|'); return { GK: g.split(','), DEF: (d || '').split(','), MID: (m || '').split(','), FWD: (f || '').split(',') };
}
const ALL_CLUBS = {};
LEAGUES.forEach(l => l.clubs.forEach(c => { ALL_CLUBS[c[0]] = { name: c[0], league: l.n, leagueId: l.id, col: c[1], sq: parseSq(c[2]) }; }));
const findClub = name => { const k = Object.keys(ALL_CLUBS).find(x => x.toLowerCase() === String(name).trim().toLowerCase()); return k ? ALL_CLUBS[k] : null; };
const randomClub = () => { const ks = Object.keys(ALL_CLUBS); return ALL_CLUBS[ks[Math.floor(Math.random() * ks.length)]]; };
