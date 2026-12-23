'use strict';
// Pelaajakorttien arvot luettu korttikuvista.  shot = potkutaito, pass = syöttötaito, as = hyökkäystaito, ds = puolustustaito
const mk = (id, name, pos, shot, pass, as, ds) => ({ id, name, pos, shot, pass, as, ds, img: `assets/players/${id}.png` });

const FORWARDS = [
  mk('004', 'Salah', 'FWD', 9, 7, 7, 4),
  mk('005', 'Saka', 'FWD', 8, 7, 10, 5),
  mk('006', 'Yamal', 'FWD', 8, 7, 9, 4),
  mk('007', 'Lautaro', 'FWD', 10, 6, 9, 4),
];
const MIDFIELDERS = [
  mk('009', 'Pedri', 'MID', 8, 8, 9, 6),
  mk('010', 'Rice', 'MID', 7, 7, 8, 7),
  mk('011', 'Gavi', 'MID', 9, 8, 9, 5),
  mk('012', 'Rodri', 'MID', 6, 7, 7, 6),
  mk('013', 'Musiala', 'MID', 7, 8, 8, 6),
  mk('014', 'Wirtz', 'MID', 8, 7, 9, 6),
  mk('015', 'Foden', 'MID', 6, 8, 6, 7),
  mk('016', 'Palmer', 'MID', 7, 7, 7, 6),
  mk('017', 'Fernandes', 'MID', 6, 8, 8, 5),
  mk('018', 'Casemiro', 'MID', 9, 7, 9, 6),
  mk('019', 'Modric', 'MID', 7, 7, 6, 7),
  mk('020', 'Kimmich', 'MID', 6, 8, 7, 7),
  mk('021', 'Kovacic', 'MID', 7, 7, 8, 6),
  mk('022', 'Odegard', 'MID', 8, 8, 8, 5),
  mk('023', 'Valverde', 'MID', 7, 7, 9, 6),
  mk('024', 'Bellingham', 'MID', 6, 8, 7, 7),
];
const DEFENDERS = [
  mk('025', 'Van Dijk', 'DEF', 5, 7, 5, 9),
  mk('026', 'Dias', 'DEF', 4, 6, 4, 10),
  mk('027', 'Trent', 'DEF', 6, 8, 5, 9),
  mk('028', 'Rüdiger', 'DEF', 4, 7, 4, 8),
  mk('029', 'Araujo', 'DEF', 5, 6, 5, 9),
  mk('030', 'Balde', 'DEF', 4, 7, 4, 10),
  mk('031', 'Konaté', 'DEF', 5, 8, 6, 8),
  mk('032', 'Gabriel', 'DEF', 6, 7, 5, 9),
  mk('033', 'Saliba', 'DEF', 4, 6, 4, 10),
  mk('034', 'Bastoni', 'DEF', 5, 7, 5, 8),
  mk('035', 'Davies', 'DEF', 6, 7, 6, 9),
  mk('036', 'Hakimi', 'DEF', 4, 6, 5, 9),
  mk('037', 'Mendes', 'DEF', 5, 7, 4, 10),
  mk('038', 'Timber', 'DEF', 6, 8, 6, 9),
  mk('039', 'Robertson', 'DEF', 5, 6, 5, 8),
  mk('040', 'Ascencio', 'DEF', 4, 7, 4, 10),
];
// save = torjunta, pass = syöttö, rebound = d10-arvot joilla pallo kimpoaa, corner = d10-arvo jolla kulmapotku
const gk = (id, name, save, pass, rebound, corner) => ({ id, name, pos: 'GK', save, pass, rebound, corner, img: `assets/players/${id}.png` });
const GOALIES = [
  gk('041', 'Courtois', 8, 8, [1], 2),
  gk('042', 'Neuer', 8, 8, [1], 2),
  gk('043', 'Ederson', 7, 7, [1, 2], 3),
  gk('044', 'Alisson', 7, 7, [1, 2], 3),
  gk('045', 'Raya', 6, 6, [1, 2], 3),
  gk('046', 'Ter Stegen', 6, 6, [1, 2], 3),
  gk('047', 'Donnarumma', 8, 7, [1, 2], 3),
  gk('048', 'Sommer', 8, 7, [1, 2], 3),
];
// max = [oranssi (puolustuslinja), sininen (keskikenttä), vihreä (hyökkäyslinja)]
const coach = (id, name, attacks, tactics, counter, max) => ({ id, name, attacks, tactics, counter, max, img: `assets/players/${id}.png` });
const COACHES = [
  coach('060', 'Mourinho', 4, 12, 7, [4, 4, 3]),
  coach('061', 'Guardiola', 4, 12, 7, [4, 4, 3]),
  coach('062', 'Ancelotti', 3, 10, 7, [4, 3, 2]),
  coach('063', 'Klopp', 3, 10, 7, [4, 3, 2]),
  coach('064', 'Simeone', 3, 9, 6, [3, 3, 2]),
  coach('065', 'Conte', 3, 9, 6, [3, 3, 2]),
];

// Taktiikkakortit
const TACTICS = [
  ['001', 'attack', 2], ['002', 'attack', 3], ['003', 'attack', 5],
  ['005', 'counter', 0],
  ['006', 'defense', 2], ['007', 'defense', 4], ['008', 'defense', 5],
  ['009', 'pass', 2], ['010', 'pass', 3], ['011', 'pass', 5],
  ['012', 'save', 2], ['013', 'save', 3], ['014', 'save', 4], ['015', 'save', 5],
  ['016', 'shot', 2], ['017', 'shot', 3], ['018', 'shot', 4], ['019', 'shot', 5],
  ['021', 'skill', 0], ['022', 'steal', 0], ['023', 'counter', 0], ['024', 'extra', 0], ['move1', 'move', 0], ['move2', 'move', 0],
].map(([id, type, v]) => ({
  id, type, v, img: `assets/tactics/${type === 'move' ? 'move' : id}.png`,
  label: ({
    attack: `Hyökkäys +${v}`, defense: `Puolustus +${v}`, pass: `Syöttö +${v}`, save: `Torjunta +${v}`, shot: `Potku +${v}`,
    counter: 'Vastahyökkäys', skill: 'Skill Pass', steal: 'Steal the Ball', extra: 'Extra Throw', move: 'Move',
  })[type],
}));

// ---- pelaajien hinnat: kallein hyökkääjä 100 000 000 €, muut suhteessa arvoihin (paras mahdollinen joukkue ≈ 500 000 000 €)
const PRICE_SCORE = {
  FWD: p => p.shot * 1.2 + p.as * 1.2 + p.pass * 0.6 + p.ds * 0.2,
  MID: p => p.as + p.pass + p.shot * 0.7 + p.ds * 0.9,
  DEF: p => p.ds * 1.6 + p.pass * 0.5 + p.as * 0.3 + p.shot * 0.2,
  GK: p => p.save * 1.6 + p.pass * 0.6 - (p.rebound.length - 1) * 0.5,
};
const PRICE_TOP = { FWD: 100000000, MID: 45000000, DEF: 28000000, GK: 30000000 };
[['FWD', FORWARDS], ['MID', MIDFIELDERS], ['DEF', DEFENDERS], ['GK', GOALIES]].forEach(([pos, list]) => {
  const top = Math.max(...list.map(PRICE_SCORE[pos]));
  list.forEach(p => { p.price = Math.round(PRICE_TOP[pos] * Math.pow(PRICE_SCORE[pos](p) / top, 3) / 100000) * 100000; });
});
const fmtEUR = v => v.toLocaleString('fi-FI').replace(/\u00a0/g, ' ') + ' €';
const fmtM = v => Math.round(v / 1e6) + ' M€';

// ---- joukkueiden värit (Premier League -seurojen yleisimmät värit)
// hex = täyttöväri, card = kortin taustaväri, ink = teksti täyttövärin päällä, ui = teksti tummalla taustalla
const PL_COLORS = [
  { id: 'red', n: 'Punainen', hex: '#e0252d', card: '#cf1f27', ink: '#ffffff', ui: '#ff6b6b' },
  { id: 'royal', n: 'Sininen', hex: '#2f6fd6', card: '#2c63c5', ink: '#ffffff', ui: '#7fb0ff' },
  { id: 'sky', n: 'Taivaansininen', hex: '#6cb3e8', card: '#3f8ecb', ink: '#10243a', ui: '#6cb3e8' },
  { id: 'white', n: 'Valkoinen', hex: '#f2f2f2', card: '#8793a1', ink: '#1b1b1b', ui: '#f2f2f2' },
  { id: 'claret', n: 'Viininpunainen', hex: '#8a2b45', card: '#7a2540', ink: '#ffffff', ui: '#e07a97' },
  { id: 'yellow', n: 'Keltainen', hex: '#f5c400', card: '#c99400', ink: '#1b1b1b', ui: '#f5c400' },
  { id: 'black', n: 'Musta', hex: '#2d2d2d', card: '#3d434d', ink: '#ffffff', ui: '#b4bac4' },
  { id: 'orange', n: 'Oranssi', hex: '#f26b1d', card: '#e05a0c', ink: '#ffffff', ui: '#ff9a5c' },
  { id: 'green', n: 'Vihreä', hex: '#1f9d55', card: '#198a49', ink: '#ffffff', ui: '#52d38a' },
  { id: 'navy', n: 'Tummansininen', hex: '#1a2f5a', card: '#23407a', ink: '#ffffff', ui: '#7ea0e8' },
];
const colorById = id => PL_COLORS.find(c => c.id === id) || PL_COLORS[1];
const CLUB_COLOR = {
  'Arsenal': 'red', 'Aston Villa': 'claret', 'Bournemouth': 'red', 'Brentford': 'red', 'Brighton': 'royal', 'Burnley': 'claret',
  'Chelsea': 'royal', 'Crystal Palace': 'royal', 'Everton': 'royal', 'Fulham': 'white', 'Leeds United': 'white', 'Liverpool': 'red',
  'Manchester City': 'sky', 'Manchester United': 'red', 'Newcastle United': 'black', 'Nottingham Forest': 'red', 'Sunderland': 'red',
  'Tottenham Hotspur': 'white', 'West Ham United': 'claret', 'Wolverhampton': 'yellow',
};
// ---- seurojen nykyiset pelaajat rooleittain (maalivahti, puolustajat, keskikenttä, hyökkääjät)
const PL_SQUADS = {
  'Arsenal': { GK: ['Raya'], DEF: ['Saliba', 'Gabriel', 'White', 'Timber'], MID: ['Rice', 'Ødegaard', 'Zubimendi', 'Merino'], FWD: ['Saka', 'Gyökeres'] },
  'Aston Villa': { GK: ['Martínez'], DEF: ['Konsa', 'Mings', 'Cash', 'Digne'], MID: ['McGinn', 'Tielemans', 'Rogers', 'Kamara'], FWD: ['Watkins', 'Bailey'] },
  'Bournemouth': { GK: ['Petrović'], DEF: ['Senesi', 'Zabarnyi', 'Smith', 'Truffert'], MID: ['Tavernier', 'Scott', 'Christie', 'Adams'], FWD: ['Evanilson', 'Kluivert'] },
  'Brentford': { GK: ['Kelleher'], DEF: ['Collins', 'Pinnock', 'Henry', 'Ajer'], MID: ['Nørgaard', 'Jensen', 'Damsgaard', 'Yarmoliuk'], FWD: ['Thiago', 'Schade'] },
  'Brighton': { GK: ['Verbruggen'], DEF: ['Van Hecke', 'Dunk', 'Estupiñán', 'Veltman'], MID: ['Mitoma', 'Gross', 'Baleba', 'Hinshelwood'], FWD: ['Welbeck', 'Rutter'] },
  'Burnley': { GK: ['Dubravka'], DEF: ['Estève', 'Hartman', 'Humphreys', 'Roberts'], MID: ['Cullen', 'Laurent', 'Ugochukwu', 'Hannibal'], FWD: ['Anthony', 'Flemming'] },
  'Chelsea': { GK: ['Sánchez'], DEF: ['Colwill', 'Chalobah', 'Gusto', 'Cucurella'], MID: ['Caicedo', 'Enzo', 'Palmer', 'Estêvão'], FWD: ['João Pedro', 'Pedro Neto'] },
  'Crystal Palace': { GK: ['Henderson'], DEF: ['Lacroix', 'Guéhi', 'Muñoz', 'Mitchell'], MID: ['Wharton', 'Hughes', 'Sarr', 'Lerma'], FWD: ['Mateta', 'Larsen'] },
  'Everton': { GK: ['Pickford'], DEF: ['Tarkowski', 'Keane', 'O\u2019Brien', 'Mykolenko'], MID: ['Garner', 'Gueye', 'Iroegbunam', 'Dewsbury-Hall'], FWD: ['Beto', 'Ndiaye'] },
  'Fulham': { GK: ['Leno'], DEF: ['Bassey', 'Diop', 'Robinson', 'Tete'], MID: ['Lukić', 'Berge', 'Iwobi', 'Wilson'], FWD: ['Jiménez', 'Muniz'] },
  'Leeds United': { GK: ['Darlow'], DEF: ['Struijk', 'Bijol', 'Rodon', 'Gudmundsson'], MID: ['Tanaka', 'Stach', 'Aaronson', 'Ampadu'], FWD: ['Calvert-Lewin', 'Piroe'] },
  'Liverpool': { GK: ['Alisson'], DEF: ['Van Dijk', 'Konaté', 'Kerkez', 'Frimpong'], MID: ['Mac Allister', 'Szoboszlai', 'Gravenberch', 'Wirtz'], FWD: ['Salah', 'Ekitiké'] },
  'Manchester City': { GK: ['Donnarumma'], DEF: ['Dias', 'Gvardiol', 'Aké', 'Stones'], MID: ['Rodri', 'Bernardo', 'Foden', 'Reijnders'], FWD: ['Haaland', 'Marmoush'] },
  'Manchester United': { GK: ['Lammens'], DEF: ['Maguire', 'Martínez', 'Yoro', 'Dalot'], MID: ['Ugarte', 'Fernandes', 'Mount', 'Mainoo'], FWD: ['Cunha', 'Šeško'] },
  'Newcastle United': { GK: ['Pope'], DEF: ['Botman', 'Burn', 'Trippier', 'Livramento'], MID: ['Guimarães', 'Tonali', 'Joelinton', 'Miley'], FWD: ['Gordon', 'Woltemade'] },
  'Nottingham Forest': { GK: ['Sels'], DEF: ['Murillo', 'Milenković', 'Aina', 'Williams'], MID: ['Anderson', 'Sangaré', 'Gibbs-White', 'Yates'], FWD: ['Wood', 'Hudson-Odoi'] },
  'Sunderland': { GK: ['Roefs'], DEF: ['Ballard', 'Mukiele', 'Hume', 'Geertruida'], MID: ['Xhaka', 'Sadiki', 'Le Fée', 'Neil'], FWD: ['Isidor', 'Brobbey'] },
  'Tottenham Hotspur': { GK: ['Vicario'], DEF: ['Van de Ven', 'Romero', 'Porro', 'Udogie'], MID: ['Palhinha', 'Bentancur', 'Bergvall', 'Kudus'], FWD: ['Richarlison', 'Solanke'] },
  'West Ham United': { GK: ['Areola'], DEF: ['Todibo', 'Mavropanos', 'Wan-Bissaka', 'Diouf'], MID: ['Souček', 'Álvarez', 'Paquetá', 'Fernandes'], FWD: ['Bowen', 'Wilson'] },
  'Wolverhampton': { GK: ['José Sá'], DEF: ['Toti', 'Mosquera', 'Bueno', 'Krejčí'], MID: ['André', 'Gomes', 'Bellegarde', 'Lemina'], FWD: ['Strand Larsen', 'Hwang'] },
};
