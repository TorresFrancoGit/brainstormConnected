import type { Board, RelationType, TagDefinition, WorkspaceDocument } from "@/types/graph";
import { createId } from "./graph-utils";

export const DEFAULT_RELATION_TYPES: RelationType[] = [
  {
    id: "rel_related",
    label: "Relacionado",
    color: "#818cf8",
    lineStyle: "solid",
    directed: false,
    description: "Conexión conceptual o temática general",
  },
  {
    id: "rel_depends",
    label: "Depende de",
    color: "#22d3ee",
    lineStyle: "solid",
    directed: true,
    description: "Requiere o se apoya en la idea destino",
  },
  {
    id: "rel_affects",
    label: "Afecta a",
    color: "#f59e0b",
    lineStyle: "dashed",
    directed: true,
    description: "Modificar esta idea altera el balance o estado de la otra",
  },
  {
    id: "rel_conflict",
    label: "Conflicto",
    color: "#f43f5e",
    lineStyle: "dotted",
    directed: false,
    description: "Tensión, riesgo o incompatibilidad potencial",
  },
  {
    id: "rel_unlocks",
    label: "Desbloquea",
    color: "#10b981",
    lineStyle: "solid",
    directed: true,
    description: "Habilita o genera una nueva posibilidad",
  },
];

export const DEFAULT_TAGS: TagDefinition[] = [
  { id: "tag_core", name: "Núcleo", color: "#8b5cf6" },
  { id: "tag_system", name: "Sistema", color: "#06b6d4" },
  { id: "tag_risk", name: "Riesgo", color: "#f43f5e" },
  { id: "tag_idea", name: "Idea nueva", color: "#10b981" },
];

export function createBlankBoard(name: string, description = ""): Board {
  const now = new Date().toISOString();
  return {
    id: createId("board"),
    name: name.trim() || "Nuevo tablero",
    description: description.trim(),
    nodes: [
      {
        id: createId("node"),
        title: "Idea central",
        notes:
          "Hacé **doble clic** en cualquier lugar para crear nuevas ideas y conectalas arrastrando o escribiendo `[[nombre]]` aquí.",
        tagIds: ["tag_core"],
        status: "active",
        featured: true,
        canvasPos: { x: 0, y: 0 },
        graphPos: { x: 0, y: 0 },
        pinned: false,
        createdAt: now,
        updatedAt: now,
      },
    ],
    edges: [],
    tags: structuredClone(DEFAULT_TAGS),
    relationTypes: structuredClone(DEFAULT_RELATION_TYPES),
    createdAt: now,
    updatedAt: now,
  };
}

export function createMinecraftSeedBoard(): Board {
  const now = new Date().toISOString();

  const tags: TagDefinition[] = [
    { id: "mc_econ", name: "Economía", color: "#f59e0b" },
    { id: "mc_prog", name: "Progresión", color: "#8b5cf6" },
    { id: "mc_combat", name: "Combate / PvE", color: "#f43f5e" },
    { id: "mc_social", name: "Social", color: "#10b981" },
    { id: "mc_admin", name: "Balance / Admin", color: "#06b6d4" },
  ];

  const nodes = [
    {
      id: "mc_n1",
      title: "Economía Base",
      notes:
        "Moneda principal del servidor. Todo cambio en drops o recompensas impacta directo en [[Sumideros de Dinero]] y [[Subastas de Jugadores]].\n\n- Meta: evitar inflación semanal.\n- Revisar tasa de emisión por hora.",
      tagIds: ["mc_econ"],
      status: "active" as const,
      featured: true,
      canvasPos: { x: 0, y: 0 },
      graphPos: { x: 0, y: 0 },
      pinned: false,
    },
    {
      id: "mc_n2",
      title: "Granjas Automáticas",
      notes:
        "Granjas de mobs y cultivos construidas por jugadores. Generan recursos masivos que presionan la [[Economía Base]] y el rendimiento (TPS) de [[Control de Lag y Límites]].",
      tagIds: ["mc_econ", "mc_admin"],
      status: "review" as const,
      canvasPos: { x: -340, y: -190 },
      graphPos: { x: -200, y: -120 },
    },
    {
      id: "mc_n3",
      title: "Sumideros de Dinero",
      notes:
        "Mecánicas diseñadas para retirar moneda de circulación: impuestos en [[Subastas de Jugadores]], reparaciones de [[Encantamientos Custom]] y alquiler de parcelas en [[Clanes y Territorios]].",
      tagIds: ["mc_econ", "mc_admin"],
      status: "active" as const,
      canvasPos: { x: 340, y: -190 },
      graphPos: { x: 210, y: -110 },
    },
    {
      id: "mc_n4",
      title: "Subastas de Jugadores",
      notes:
        "Mercado libre entre jugadores con comisión del 5%. Depende de la [[Economía Base]] y se nutre de los drops de [[Dungeons PvE]] y [[Encantamientos Custom]].",
      tagIds: ["mc_econ", "mc_social"],
      status: "active" as const,
      canvasPos: { x: 380, y: 80 },
      graphPos: { x: 230, y: 70 },
    },
    {
      id: "mc_n5",
      title: "Dungeons PvE",
      notes:
        "Instancias cooperativas con jefes semanales. Fuente principal de ítems raros para [[Encantamientos Custom]] y motivación para subir [[Rangos de Progresión]].",
      tagIds: ["mc_combat", "mc_prog"],
      status: "active" as const,
      canvasPos: { x: 40, y: 260 },
      graphPos: { x: 30, y: 210 },
    },
    {
      id: "mc_n6",
      title: "Encantamientos Custom",
      notes:
        "Efectos especiales fuera del vanilla. Hay que cuidar el balance frente a [[Arena PvP]] para no crear builds imposibles de contrarrestar.",
      tagIds: ["mc_prog", "mc_combat"],
      status: "review" as const,
      canvasPos: { x: 380, y: 310 },
      graphPos: { x: 220, y: 220 },
    },
    {
      id: "mc_n7",
      title: "Arena PvP",
      notes:
        "Combate competitivo por temporadas. Requiere reglas claras sobre qué [[Encantamientos Custom]] están permitidos y alimenta la rivalidad de [[Clanes y Territorios]].",
      tagIds: ["mc_combat", "mc_social"],
      status: "idea" as const,
      canvasPos: { x: 700, y: 220 },
      graphPos: { x: 380, y: 120 },
    },
    {
      id: "mc_n8",
      title: "Clanes y Territorios",
      notes:
        "Protección de zonas y bancos compartidos. El mantenimiento semanal funciona como uno de los principales [[Sumideros de Dinero]].",
      tagIds: ["mc_social"],
      status: "active" as const,
      canvasPos: { x: 690, y: -90 },
      graphPos: { x: 360, y: -90 },
    },
    {
      id: "mc_n9",
      title: "Rangos de Progresión",
      notes:
        "Niveles ganados jugando (no Pay-to-Win). Desbloquean acceso a [[Dungeons PvE]], más slots en [[Subastas de Jugadores]] y cosméticos de [[Eventos Semanales]].",
      tagIds: ["mc_prog"],
      status: "active" as const,
      canvasPos: { x: -340, y: 120 },
      graphPos: { x: -210, y: 90 },
    },
    {
      id: "mc_n10",
      title: "Misiones Diarias",
      notes:
        "Objetivos cortos para retención diaria. Dan experiencia para [[Rangos de Progresión]] y pequeñas recompensas en [[Economía Base]].",
      tagIds: ["mc_prog", "mc_social"],
      status: "active" as const,
      canvasPos: { x: -670, y: 10 },
      graphPos: { x: -370, y: 10 },
    },
    {
      id: "mc_n11",
      title: "Eventos Semanales",
      notes:
        "Torneos y jefes mundiales los fines de semana. Dinamizan [[Clanes y Territorios]] y [[Arena PvP]], pero hay que limitar recompensas monetarias para no romper [[Economía Base]].",
      tagIds: ["mc_social", "mc_combat"],
      status: "idea" as const,
      canvasPos: { x: -320, y: 340 },
      graphPos: { x: -190, y: 250 },
    },
    {
      id: "mc_n12",
      title: "Control de Lag y Límites",
      notes:
        "Límites de tolvas, entidades por chunk y spawners. Entra en tensión directa con [[Granjas Automáticas]] y necesita monitoreo cuando corren [[Eventos Semanales]].",
      tagIds: ["mc_admin"],
      status: "blocked" as const,
      canvasPos: { x: -670, y: -230 },
      graphPos: { x: -370, y: -170 },
    },
  ].map((n) => ({ ...n, createdAt: now, updatedAt: now }));

  const edges = [
    {
      id: "mc_e1",
      source: "mc_n2",
      target: "mc_n1",
      relationTypeId: "rel_affects",
      note: "Exceso de ítems farmeables genera inflación rápida si se venden a tienda del servidor.",
    },
    {
      id: "mc_e2",
      source: "mc_n2",
      target: "mc_n12",
      relationTypeId: "rel_conflict",
      note: "Demasiadas tolvas y entidades reducen TPS.",
    },
    {
      id: "mc_e3",
      source: "mc_n3",
      target: "mc_n1",
      relationTypeId: "rel_affects",
      note: "Retira moneda para estabilizar precios.",
    },
    {
      id: "mc_e4",
      source: "mc_n4",
      target: "mc_n1",
      relationTypeId: "rel_depends",
      note: "Usa la moneda principal para pujas y compras directas.",
    },
    {
      id: "mc_e5",
      source: "mc_n4",
      target: "mc_n3",
      relationTypeId: "rel_affects",
      note: "El impuesto del 5% actúa como sumidero automático.",
    },
    {
      id: "mc_e6",
      source: "mc_n5",
      target: "mc_n6",
      relationTypeId: "rel_unlocks",
      note: "Los jefes sueltan libros y materiales exclusivos.",
    },
    {
      id: "mc_e7",
      source: "mc_n6",
      target: "mc_n4",
      relationTypeId: "rel_affects",
      note: "Los ítems encantados dominan el mercado de gama alta.",
    },
    {
      id: "mc_e8",
      source: "mc_n6",
      target: "mc_n7",
      relationTypeId: "rel_conflict",
      note: "Sin nerfs específicos en PvP, desbalancea los duelos.",
    },
    {
      id: "mc_e9",
      source: "mc_n6",
      target: "mc_n3",
      relationTypeId: "rel_affects",
      note: "Aplicar o reparar encantamientos cuesta moneda.",
    },
    {
      id: "mc_e10",
      source: "mc_n8",
      target: "mc_n3",
      relationTypeId: "rel_affects",
      note: "El mantenimiento semanal de chunks retira dinero del servidor.",
    },
    {
      id: "mc_e11",
      source: "mc_n7",
      target: "mc_n8",
      relationTypeId: "rel_related",
      note: "Ranking de clanes conectado con victorias de arena.",
    },
    {
      id: "mc_e12",
      source: "mc_n9",
      target: "mc_n5",
      relationTypeId: "rel_unlocks",
      note: "Rangos más altos habilitan dungeons de mayor dificultad.",
    },
    {
      id: "mc_e13",
      source: "mc_n9",
      target: "mc_n4",
      relationTypeId: "rel_unlocks",
      note: "Más espacios simultáneos de venta al subir de rango.",
    },
    {
      id: "mc_e14",
      source: "mc_n10",
      target: "mc_n9",
      relationTypeId: "rel_unlocks",
      note: "Fuente estable de experiencia para jugadores casuales.",
    },
    {
      id: "mc_e15",
      source: "mc_n10",
      target: "mc_n1",
      relationTypeId: "rel_affects",
      note: "Pequeña inyección controlada de moneda diaria.",
    },
    {
      id: "mc_e16",
      source: "mc_n11",
      target: "mc_n1",
      relationTypeId: "rel_affects",
      note: "Recompensas grandes pueden distorsionar el mercado si no son cosméticas.",
    },
    {
      id: "mc_e17",
      source: "mc_n11",
      target: "mc_n5",
      relationTypeId: "rel_related",
      note: "Comparte mecánicas de jefes y balance de equipo.",
    },
    {
      id: "mc_e18",
      source: "mc_n11",
      target: "mc_n12",
      relationTypeId: "rel_depends",
      note: "Requiere capacidad del servidor para picos de jugadores simultáneos.",
    },
  ].map((e) => ({ ...e, createdAt: now }));

  return {
    id: "board_mc_example",
    name: "Servidor Minecraft — Mecánicas",
    description:
      "Ejemplo interactivo para visualizar cómo economía, progresión, combate y límites técnicos interactúan entre sí.",
    nodes,
    edges,
    tags,
    relationTypes: structuredClone(DEFAULT_RELATION_TYPES),
    createdAt: now,
    updatedAt: now,
  };
}

export function createProductSeedBoard(): Board {
  const now = new Date().toISOString();

  const tags: TagDefinition[] = [
    { id: "pr_strat", name: "Estrategia", color: "#8b5cf6" },
    { id: "pr_ux", name: "Producto / UX", color: "#06b6d4" },
    { id: "pr_growth", name: "Crecimiento", color: "#10b981" },
    { id: "pr_metric", name: "Métricas", color: "#f59e0b" },
  ];

  const nodes = [
    {
      id: "pr_n1",
      title: "Propuesta de Valor",
      notes:
        "Definir en una frase qué problema concreto resuelve la app y para quién. Guía tanto el [[MVP Funcional]] como la [[Landing Page]].",
      tagIds: ["pr_strat"],
      status: "active" as const,
      featured: true,
      canvasPos: { x: 0, y: 0 },
      graphPos: { x: 0, y: 0 },
      pinned: false,
    },
    {
      id: "pr_n2",
      title: "MVP Funcional",
      notes:
        "Versión mínima enfocada en el flujo central. Necesita un [[Onboarding en 60s]] para que los usuarios de la [[Beta Cerrada]] entiendan el valor sin tutoriales largos.",
      tagIds: ["pr_ux"],
      status: "active" as const,
      canvasPos: { x: -290, y: 60 },
      graphPos: { x: -180, y: 40 },
    },
    {
      id: "pr_n3",
      title: "Onboarding en 60s",
      notes:
        "Incluir plantillas interactivas de ejemplo desde el primer segundo para evitar el síndrome de la pantalla en blanco.",
      tagIds: ["pr_ux"],
      status: "active" as const,
      canvasPos: { x: -290, y: 270 },
      graphPos: { x: -190, y: 190 },
    },
    {
      id: "pr_n4",
      title: "Landing Page",
      notes:
        "Captación clara con demo interactiva y lista de espera para alimentar la [[Beta Cerrada]].",
      tagIds: ["pr_growth"],
      status: "idea" as const,
      canvasPos: { x: 300, y: -20 },
      graphPos: { x: 190, y: -20 },
    },
    {
      id: "pr_n5",
      title: "Beta Cerrada",
      notes:
        "Primeros 30 usuarios reales probando casos de uso distintos. Produce datos para [[Retención Semana 2]] y entrevistas de [[Feedback Cualitativo]].",
      tagIds: ["pr_growth"],
      status: "review" as const,
      canvasPos: { x: 260, y: 200 },
      graphPos: { x: 170, y: 140 },
    },
    {
      id: "pr_n6",
      title: "Retención Semana 2",
      notes:
        "Señal real de utilidad: ¿vuelven a abrir sus mapas una semana después? Depende fuerte de [[Onboarding en 60s]].",
      tagIds: ["pr_metric"],
      status: "idea" as const,
      canvasPos: { x: -10, y: 360 },
      graphPos: { x: -10, y: 260 },
    },
    {
      id: "pr_n7",
      title: "Feedback Cualitativo",
      notes:
        "Patrones repetidos de fricción y nuevas ideas priorizadas para la iteración v2.",
      tagIds: ["pr_metric", "pr_strat"],
      status: "idea" as const,
      canvasPos: { x: 560, y: 280 },
      graphPos: { x: 340, y: 210 },
    },
  ].map((n) => ({ ...n, createdAt: now, updatedAt: now }));

  const edges = [
    {
      id: "pr_e1",
      source: "pr_n2",
      target: "pr_n1",
      relationTypeId: "rel_depends",
      note: "El alcance del MVP debe responder directo a la propuesta de valor.",
    },
    {
      id: "pr_e2",
      source: "pr_n4",
      target: "pr_n1",
      relationTypeId: "rel_depends",
      note: "El copy traduce la propuesta de valor en beneficios claros.",
    },
    {
      id: "pr_e3",
      source: "pr_n3",
      target: "pr_n6",
      relationTypeId: "rel_affects",
      note: "Una primera experiencia fluida multiplica la retención.",
    },
    {
      id: "pr_e4",
      source: "pr_n2",
      target: "pr_n5",
      relationTypeId: "rel_unlocks",
      note: "Habilita invitar a los primeros testers.",
    },
    {
      id: "pr_e5",
      source: "pr_n4",
      target: "pr_n5",
      relationTypeId: "rel_unlocks",
      note: "Atrae candidatos interesados.",
    },
    {
      id: "pr_e6",
      source: "pr_n5",
      target: "pr_n6",
      relationTypeId: "rel_unlocks",
      note: "Genera las primeras cohortes medibles.",
    },
    {
      id: "pr_e7",
      source: "pr_n5",
      target: "pr_n7",
      relationTypeId: "rel_unlocks",
      note: "Conversaciones directas con usuarios reales.",
    },
    {
      id: "pr_e8",
      source: "pr_n7",
      target: "pr_n2",
      relationTypeId: "rel_affects",
      note: "Prioriza mejoras y elimina features innecesarias.",
    },
  ].map((e) => ({ ...e, createdAt: now }));

  return {
    id: "board_product_example",
    name: "Lanzamiento de Producto (Genérico)",
    description:
      "Plantilla de ejemplo para mostrar cómo mapear estrategia, UX y métricas en cualquier área.",
    nodes,
    edges,
    tags,
    relationTypes: structuredClone(DEFAULT_RELATION_TYPES),
    createdAt: now,
    updatedAt: now,
  };
}

export function createInitialWorkspace(): WorkspaceDocument {
  const mcBoard = createMinecraftSeedBoard();
  const productBoard = createProductSeedBoard();
  return {
    schemaVersion: 1,
    activeBoardId: mcBoard.id,
    boards: [mcBoard, productBoard],
  };
}
