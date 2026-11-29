// Cuentas de la demo «Onza Demo»: única fuente para la semilla (reset.mjs), el simulador local y docs/demo.md.
// Todas ficticias, en el dominio reservado para pruebas `onza.test`. La contraseña NO vive acá: se pasa con DEMO_PASSWORD.

export const DEMO_DOMAIN = "onza.test";
export const VENUES = {
  salaNorte: "20000000-0000-4000-8000-000000000001",
  patioCentral: "20000000-0000-4000-8000-000000000002",
  clubCero: "20000000-0000-4000-8000-000000000003",
  picnic: "20000000-0000-4000-8000-000000000004",
};
export const ORGS = {
  picnic: "70000000-0000-4000-8000-000000000001",
  norte: "70000000-0000-4000-8000-000000000002",
};

const at = (local) => `${local}@${DEMO_DOMAIN}`;

/** Operador demo de la plataforma (además del operador real, que entra con Google). */
export const OPERATOR = { email: at("mega"), name: "Mega Admin" };

/** Personas de empresa: el rol de empresa decide qué ven (owner = todo; staff = la barra de sus locales). */
export const TEAM = [
  { email: at("dueno.picnic"), name: "Dueño de Picnic", org: ORGS.picnic, role: "owner", venues: null },
  { email: at("barra.picnic"), name: "Barra de Picnic", org: ORGS.picnic, role: "staff", venues: [VENUES.picnic] },
  { email: at("duena.norte"), name: "Dueña de Norte", org: ORGS.norte, role: "owner", venues: null },
  { email: at("barra.norte"), name: "Barra de Sala Norte", org: ORGS.norte, role: "staff", venues: [VENUES.salaNorte] },
  { email: at("barra.patio"), name: "Barra de Patio Central", org: ORGS.norte, role: "staff", venues: [VENUES.patioCentral] },
];

/** Clientes para probar pedidos, Amigos y el mapa. `at` = local donde comparten que están (se renueva con demo:refresh). */
export const CUSTOMERS = [
  { email: at("ana"), name: "Ana Solano", username: "ana", drink: "Gin tonic", at: VENUES.picnic },
  { email: at("beto"), name: "Beto Rojas", username: "beto", drink: "Cerveza", at: VENUES.picnic },
  { email: at("caro"), name: "Carolina Mora", username: "caro", drink: "Margarita", at: VENUES.salaNorte },
  { email: at("dani"), name: "Daniel Vargas", username: "dani", drink: "Negroni", at: VENUES.picnic },
  { email: at("eli"), name: "Elizabeth Castro", username: "eli", drink: "Mojito", at: VENUES.patioCentral },
  { email: at("fer"), name: "Fernando Jiménez", username: "fer", drink: "Michelada", at: VENUES.salaNorte },
  { email: at("gabi"), name: "Gabriela Quesada", username: "gabi", drink: "Spritz", at: null },
  { email: at("hugo"), name: "Hugo Chaves", username: "hugo", drink: "Shot de guaro", at: null },
];

/** Amistades: [quien pide, quien recibe, aceptada]. Gabi le pidió a Ana y está pendiente; Hugo no tiene amigos. */
export const FRIENDSHIPS = [
  ["ana", "beto", true],
  ["ana", "caro", true],
  ["ana", "dani", true],
  ["beto", "eli", true],
  ["caro", "fer", true],
  ["gabi", "ana", false],
];

/** Multitud sin login (contraseña aleatoria) para que el mapa tenga calor: el mínimo visible es 5 personas por local. */
export const CROWD = [
  { venue: VENUES.picnic, people: 24 }, // + Ana, Beto y Dani = 27 → nivel alto (25+)
  { venue: VENUES.salaNorte, people: 10 }, // + Caro y Fer = 12 → nivel medio (10–24)
  { venue: VENUES.patioCentral, people: 5 }, // + Eli = 6 → nivel bajo (5–9)
];
export const crowdEmail = (i) => at(`multitud${String(i).padStart(2, "0")}`);

/** Variables «Probar como» (botones del acceso) que apuntan a estas cuentas. */
export const DEMO_LOGIN_ENV = {
  DEMO_CUSTOMER_EMAIL: CUSTOMERS[0].email,
  DEMO_BARTENDER_EMAIL: TEAM[1].email,
  DEMO_OWNER_EMAIL: TEAM[0].email,
  DEMO_OPERATOR_EMAIL: OPERATOR.email,
};
