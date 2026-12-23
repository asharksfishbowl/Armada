/**
 * Operator-facing explanations for the Knowledge page, tooltips, and the tutorial.
 *
 * The dashboard suite has no DOM renderer, so the checks that can fail in CI live here:
 * every pipeline destination has an explanation, and every tutorial step names a route
 * the application actually mounts.
 */

export interface KnowledgeSection {
  id: string;
  title: string;
  body: string[];
}

export const PAGE_TIPS: Record<string, string> = {
  Corpora:
    'A Corpus is ingested domain text. Ingest builds the vector database. The Map tab draws those embeddings. Agents retrieve chunks from it at run time. It carries knowledge, not model weights.',
  Training:
    'Training builds a named LoRA Adapter. Upload JSONL to make a dataset, then launch a run. A CPU smoke run cannot be promoted.',
  Models:
    'The BaseModel shortlist is the set of local models Armada can serve. A Cast freezes a small character model from a Corpus onto a USB carrier or a PCIe card.',
  Agents:
    'An Agent binds a persona, a ModelBinding, tool grants, and an optional Corpus. The same runtime runs a chef or a frontend engineer from the declaration alone.',
  Teams:
    'A Team is one manager Agent and one or more workers. The manager delegates; workers do not talk to each other outside that path.',
  Runs:
    'A Run is one execution of an Agent or Team. Success is recorded only when the agent calls finish with success. Termination alone is not success.',
  Knowledge:
    'This page explains the models and the technology Armada is built around: retrieval, adapters, bindings, and the board cast.',
};

export const NAV_TIPS: Record<string, string> = {
  '/corpora': 'A Corpus is ingested domain text. Ingest builds the vector database. The Map tab draws those embeddings. Agents retrieve chunks from it at run time. It carries knowledge, not model weights.',
  '/training': 'Training builds a named LoRA Adapter. Upload JSONL to make a dataset, then launch a run. A CPU smoke run cannot be promoted.',
  '/models': 'The BaseModel shortlist is the set of local models Armada can serve. A Cast freezes a small character model from a Corpus onto a USB carrier or a PCIe card.',
  '/agents': 'An Agent binds a persona, a ModelBinding, tool grants, and an optional Corpus. The same runtime runs a chef or a frontend engineer from the declaration alone.',
  '/teams': 'A Team is one manager Agent and one or more workers. The manager delegates; workers do not talk to each other outside that path.',
  '/runs': 'A Run is one execution of an Agent or Team. Success is recorded only when the agent calls finish with success. Termination alone is not success.',
  '/knowledge': 'This page explains the models and the technology Armada is built around: retrieval, adapters, bindings, and the board cast.',
};

export const MODEL_COLUMN_TIPS: Record<string, string> = {
  base_model_id: 'The shortlist identifier. Definitions refer to a model by this name, never by a generated id.',
  'Context window': 'How many tokens the BaseModel can read in one request.',
  Quantization: 'The weight format served for this BaseModel. It affects memory, not the Corpus.',
  'Smoke test': 'Marked when this shortlist entry is the small CPU model used to prove the pipeline runs.',
  'Binding status': 'Whether armada-models is serving this BaseModel. missing means the registry says promoted and the server does not.',
  Weights: 'Download pulls the weights onto this host. Registering a binding does not download anything.',
};

export const CAST_TIPS = {
  corpus: 'Casting trains a compact character model from this Corpus text. The BaseModel itself is too large to hardwire.',
  cast: 'Starts the board-scale train, freezes the weights to int4, and builds the PCBWay package.',
  boardType: 'USB carrier is the default. PCIe card is a separate low-profile x1 board. The USB FPGA has no PCIe link.',
  board: 'The 3D board for this cast. Click a part to highlight it.',
  die: 'A preview of the hardened int4 weights.',
  schematic: 'A flat view of the parts and nets on the selected board.',
  download: 'The PCBWay zip: Gerbers, drill, BOM, CPL, and the weight image. PCBWay builds the board. It does not fabricate a custom ASIC.',
  legend: 'Each row is one placed part. Selecting a row or a chip highlights that part.',
  cost: 'A planning estimate you can edit. It is not a PCBWay quote.',
} as const;

export const KNOWLEDGE_SECTIONS: KnowledgeSection[] = [
  {
    id: 'platform',
    title: 'What Armada is',
    body: [
      'Armada is a self-hosted platform for domain-specialized small language models and the tool-using agents that use them. One host runs the dashboard, the daemon, the forge, Postgres, and local inference.',
      'Specialization uses two channels. A Corpus carries domain knowledge that an agent retrieves. An optional LoRA Adapter carries domain behavior. The default path spends nothing and contacts no paid model provider.',
    ],
  },
  {
    id: 'pipeline',
    title: 'The pipeline',
    body: [
      'The navigation rail follows the data flow: Corpora, Training, Models, Agents, Teams, Runs. Read it top to bottom and the architecture is the order of the work.',
      'A Corpus is created, given sources, and ingested into chunks. That ingest builds the vector database. Each chunk is a 384-dimension embedding, and the corpus Map draws those vectors after a PCA projection. Training builds a dataset and launches a named run that produces a LoRA Adapter. Models lists the BaseModels, their bindings, and those adapters. An Agent names a model, a Corpus, and the tools it may use. A Team puts a manager over workers. A Run executes one of those and records every event.',
    ],
  },
  {
    id: 'models',
    title: 'Models',
    body: [
      'A BaseModel is an entry on the curated shortlist in config/base-models.yaml. Registering it writes a ModelBinding. Materializing it is a separate act that downloads the weights. A fresh install transfers zero model bytes until you choose to pull.',
      'A ModelBinding is a BaseModel plus an Adapter, or the BaseModel alone. Agents refer to the binding by tag. If the database says a binding is promoted and armada-models is not serving it, the status is missing. That is the only status that raises a badge on the navigation rail.',
      'The Models page lists the BaseModel shortlist and the Adapters produced by training. An Adapter carries the name given when the run was launched. An Agent still binds by base_model_id and adapter status. A smoke Adapter is never promotable.',
    ],
  },
  {
    id: 'cast',
    title: 'Casting a board',
    body: [
      'A shortlist BaseModel, and a LoRA Adapter trained on it, do not fit in the cast flash. Casting trains a compact character model from the Corpus text, freezes those weights to int4, and packages the board you choose for PCBWay.',
      'The USB carrier is the default. It is a 100 × 70 mm, 2-layer FR-4 board. U1 is an iCE40UP5K FPGA. U3 is a 16 Mbit SPI flash that holds the bitstream and the weight image. U2 is a USB UART. U6 is the USB ESD array. U4 makes 3.3 V. U5 makes the 1.2 V core rail. J1 is the USB-C connector. J2 is the programming header. That FPGA has no PCIe link. The parts list also names the USB pull-downs, reset pull-up, LED, and the bypass capacitors.',
      'The PCIe card is a low-profile half-length board, 167.65 × 68.90 mm, 4-layer FR-4, 1.57 mm thick, with a PCIe x1 edge. U1 is an XC7A35T in the CSG325 package, which brings out the transceivers the PCIe block needs. U2 is a 128 Mbit SPI flash. U3 makes the 1.0 V core rail. L1 is the buck inductor. U4 makes 1.8 V. U5 makes the 1.2 V transceiver rail. J2 is the JTAG header. The slot supplies 3.3 V and 12 V. The parts list names the coupling capacitors, ferrites, feedback resistors, mode straps, and bypass capacitors. The low-profile bracket is on the parts list and is fitted by hand. The package does not include a PCIe endpoint bitstream. The copper is a review route.',
      'PCBWay fabricates the chosen board. It does not fabricate a custom ASIC. The viewer, the parts list, the BOM, and the placement file use the same designators. The cost figures are a planning estimate, not a quote.',
      'The harbor NPC example is a conversational model, not a cast image. Mira and Pell talk with players and with each other from the harbor-lore Corpus. Training uses the conversation file in examples/harbor-npc. A served BaseModel, or a promoted Adapter, is what can hold that conversation. Neither the USB carrier nor the PCIe cast card holds that model.',
      'Hosting the game means putting that served model on cards in PCIe slots and adding cards until the rack can hold the concurrent conversations. The Models page rack panel counts cards, servers, and racks from figures you enter. Conversations per card stays at 1 until you replace it with a measurement. The cast PCIe card is a review package for the compact character model. It is not the host card for that conversational model.',
    ],
  },
  {
    id: 'fact-change',
    title: 'Does the model use its facts?',
    body: [
      'Evaluation asks each question twice with one record changed. When the deciding fact changes, the answer must change. When an unrelated fact changes, the answer must stay the same. Both answers have to be right for the pair to count.',
      'The scores appear beside the others on an evaluated Adapter. They do not affect promotion unless fact_change.blocks_promotion is true in config/eval.yaml. A smoke Adapter is never evaluated, so it has no scores.',
      'The Geometric Reasoner on the Models page is a separate demo of the same idea. It is a research model from Sophontic that answers True/False puzzles. It cannot chat or run an Agent, and its licence grants no patent rights.',
    ],
  },
  {
    id: 'agents',
    title: 'Agents, teams, and runs',
    body: [
      'An Agent is a declaration: persona, model, optional Corpus, tool grants, and a sandbox profile. Versions are pinned. Editing an agent does not change a run that already started.',
      'A Team has one manager and one or more workers, plus delegation limits. A Run ends with an outcome. Only an explicit finish with success counts as success. Budgets and a no-progress detector make every run terminate.',
    ],
  },
  {
    id: 'limits',
    title: 'What this build does not do',
    body: [
      'A CPU install can train only qwen3-0.6b, for 20 steps, and that smoke Adapter cannot be promoted or served. Corpus distillation stays off until config/teacher.yaml enables the teacher. Until then, a dataset comes from an uploaded JSONL file.',
      'Armada is single-operator, on a trusted network, on one host. There is no authentication and no hosted deployment. Do not expose it to an untrusted network.',
    ],
  },
];

export interface TourStep {
  id: string;
  path: string;
  target: string;
  title: string;
  body: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'rail',
    path: '/corpora',
    target: 'nav-rail',
    title: 'The rail is the pipeline',
    body: 'Read the menu from Corpora to Runs. That order is how Armada moves from domain text to a finished run. Knowledge, at the end, explains the models and the board cast.',
  },
  {
    id: 'corpora',
    path: '/corpora',
    target: 'page-corpora',
    title: 'Start with a Corpus',
    body: 'A Corpus holds the domain text an agent retrieves. Create one, upload a document or add another source, and ingest it. Ingest builds the vector database. The Map tab draws each chunk as a point in that space. Until chunks exist, retrieval returns nothing.',
  },
  {
    id: 'training',
    path: '/training',
    target: 'page-training',
    title: 'Training comes next',
    body: 'Build a dataset from an uploaded JSONL file, then launch a named run. The stage rail shows Dataset, Split, Train, Evaluate, and Promote. A CPU smoke run stops before promotion.',
  },
  {
    id: 'models',
    path: '/models',
    target: 'page-models',
    title: 'Models are the shortlist',
    body: 'The upper table is the BaseModel shortlist. The lower table lists Adapters from training runs, under the name given at launch. Download pulls the weights.',
  },
  {
    id: 'cast',
    path: '/models',
    target: 'cast-panel',
    title: 'Cast a Corpus to a board',
    body: 'Choose a USB carrier or a PCIe card. Casting trains a small character model from a Corpus, freezes it to int4, and builds the PCBWay package for that board. The legend names each chip. The calculator is an estimate, not a quote.',
  },
  {
    id: 'agents',
    path: '/agents',
    target: 'page-agents',
    title: 'An Agent uses a model',
    body: 'An Agent declaration names the persona, the model binding, the Corpus, and the tools. Open a row to inspect it. Run starts an execution.',
  },
  {
    id: 'teams',
    path: '/teams',
    target: 'page-teams',
    title: 'Teams delegate',
    body: 'A Team is a manager Agent and its workers. The manager assigns work. Workers do not coordinate with each other outside that delegation.',
  },
  {
    id: 'runs',
    path: '/runs',
    target: 'page-runs',
    title: 'Runs record what happened',
    body: 'Each Run is one execution. Open it to read the event stream. Success is recorded only when the agent finishes successfully.',
  },
  {
    id: 'knowledge',
    path: '/knowledge',
    target: 'page-knowledge',
    title: 'Knowledge explains the technology',
    body: 'This page covers Corpora, BaseModels, bindings, adapters, and the board cast. Use it whenever a term on another page is unclear.',
  },
  {
    id: 'replay',
    path: '/knowledge',
    target: 'tutorial-button',
    title: 'Replay this tour',
    body: 'Tutorial starts the spotlight again from any page. Escape closes it. Hover a label to read its tooltip.',
  },
];
