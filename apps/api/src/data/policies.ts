export interface PolicyChunk {
  id: string;
  tenantId: string;
  journalId: string | null;
  title: string;
  section: string;
  content: string;
}

// Demo policy corpus. In production this would live in D1 or a CMS and be
// editable per journal; keeping it in code makes the demo portable and
// avoids another database migration.
export const POLICY_CHUNKS: PolicyChunk[] = [
  {
    id: 'pol_fq_scope',
    tenantId: 'ten_vertex',
    journalId: 'jr_fq',
    title: 'Future Quantum — Aims and scope',
    section: 'Scope',
    content:
      'Future Quantum publishes original research on quantum information science, quantum computing, quantum communication, quantum sensing and quantum materials. We welcome experimental and theoretical work that advances the performance, scalability or fundamental understanding of quantum systems. Manuscripts must report a clear scientific advance rather than an incremental engineering result unless the engineering enables a new capability.',
  },
  {
    id: 'pol_fq_types',
    tenantId: 'ten_vertex',
    journalId: 'jr_fq',
    title: 'Future Quantum — Aims and scope',
    section: 'Article types',
    content:
      'Research articles report original results and should not exceed 12,000 words. Letters are short, high-impact reports of up to 4,000 words and 4 figures. Reviews are commissioned or proposed to the editors in advance and may be up to 15,000 words. Data papers describe datasets with reuse value and require a data availability statement.',
  },
  {
    id: 'pol_fq_format',
    tenantId: 'ten_vertex',
    journalId: 'jr_fq',
    title: 'Future Quantum — Submission and formatting',
    section: 'Manuscript preparation',
    content:
      'Manuscripts should be submitted as a single PDF with figures and tables embedded, together with editable source files. The title page must include author names, affiliations, ORCID identifiers and a corresponding author. Include a structured abstract of no more than 250 words and 3 to 6 keywords. References should follow the journal numbered style.',
  },
  {
    id: 'pol_fq_review',
    tenantId: 'ten_vertex',
    journalId: 'jr_fq',
    title: 'Future Quantum — Peer review',
    section: 'Review process',
    content:
      'All research articles undergo single-anonymous peer review: reviewers know author identities, while authors do not know reviewer identities. Editors select at least two independent reviewers. Reviewers must declare competing interests before accepting an invitation. Confidential manuscripts must not be shared or used beyond the review.',
  },
  {
    id: 'pol_fq_ai',
    tenantId: 'ten_vertex',
    journalId: 'jr_fq',
    title: 'Future Quantum — Research ethics',
    section: 'Generative AI use',
    content:
      'Authors may use generative AI tools to assist with language editing, figure preparation or code generation, but the tools cannot be listed as authors. Any substantive use of AI in data analysis, text generation or image creation must be disclosed in the methods or acknowledgements. Authors remain fully responsible for the accuracy, originality and integrity of all content.',
  },
  {
    id: 'pol_fq_data',
    tenantId: 'ten_vertex',
    journalId: 'jr_fq',
    title: 'Future Quantum — Research data',
    section: 'Data and code availability',
    content:
      'Authors must include a data availability statement describing where the data supporting the findings can be accessed. Code used for simulations or analysis should be deposited in a public repository where possible. Exceptions for proprietary or sensitive data must be justified and may be assessed by the editors.',
  },
  {
    id: 'pol_fq_fees',
    tenantId: 'ten_vertex',
    journalId: 'jr_fq',
    title: 'Future Quantum — Open access',
    section: 'Article processing charges',
    content:
      'Future Quantum is an open access journal. An article processing charge applies to accepted research articles, and current rates are listed on the journal website. Fee waivers are available for authors from eligible low- and middle-income countries. Editorial decisions are independent of the ability to pay.',
  },
  {
    id: 'pol_fe_scope',
    tenantId: 'ten_vertex',
    journalId: 'jr_fe',
    title: 'Future Energy — Aims and scope',
    section: 'Scope',
    content:
      'Future Energy publishes applied and interdisciplinary research on sustainable energy systems, including renewable generation, storage, power electronics, grid integration and decarbonisation pathways. Studies must connect technical findings to system-level implications and report assumptions transparently.',
  },
  {
    id: 'pol_fe_format',
    tenantId: 'ten_vertex',
    journalId: 'jr_fe',
    title: 'Future Energy — Submission and formatting',
    section: 'Manuscript preparation',
    content:
      'Submissions should include a graphical abstract and a concise statement of the core advance. Experimental methods must be described in sufficient detail for replication. Techno-economic studies must state cost assumptions, system boundaries, discount rates and data sources.',
  },
  {
    id: 'pol_fe_review',
    tenantId: 'ten_vertex',
    journalId: 'jr_fe',
    title: 'Future Energy — Peer review',
    section: 'Review process',
    content:
      'Manuscripts are evaluated by at least two reviewers with expertise spanning the technical and system dimensions of the work. Authors may suggest qualified reviewers but may not request the exclusion of specific individuals without a justified conflict of interest. Review reports are shared with authors in anonymised form.',
  },
  {
    id: 'pol_fe_ai',
    tenantId: 'ten_vertex',
    journalId: 'jr_fe',
    title: 'Future Energy — Editorial policies',
    section: 'AI and data integrity',
    content:
      'Generative AI may be used for language improvement or exploratory analysis. Authors must disclose AI tools in the acknowledgements and describe how outputs were verified. Fabricated references, undisclosed AI-generated images and undisclosed assistance that materially affects the scientific claims are grounds for rejection or correction.',
  },
  {
    id: 'pol_fe_data',
    tenantId: 'ten_vertex',
    journalId: 'jr_fe',
    title: 'Future Energy — Research data',
    section: 'Data and reproducibility',
    content:
      'Authors must provide the data and models needed to reproduce the central claims, including input assumptions for techno-economic models. Proprietary datasets must be described and made available under a documented access procedure.',
  },
  {
    id: 'pol_os_scope',
    tenantId: 'ten_ocean',
    journalId: 'jr_ocean',
    title: 'Ocean Science Letters — Aims and scope',
    section: 'Scope',
    content:
      'Ocean Science Letters publishes short-format research on ocean circulation, climate dynamics, marine biogeochemistry and ocean ecosystems. Papers should report a focused advance of broad interest to ocean and climate scientists, with clear implications for observation, modelling or policy.',
  },
  {
    id: 'pol_os_format',
    tenantId: 'ten_ocean',
    journalId: 'jr_ocean',
    title: 'Ocean Science Letters — Submission and formatting',
    section: 'Manuscript preparation',
    content:
      'Letters should not exceed 5,000 words including references and up to 4 display items. Include a plain-language summary of no more than 150 words. Data from Argo, satellite or model products must cite the product version and processing level.',
  },
  {
    id: 'pol_os_review',
    tenantId: 'ten_ocean',
    journalId: 'jr_ocean',
    title: 'Ocean Science Letters — Peer review',
    section: 'Review process',
    content:
      'Submissions are reviewed by at least two experts. Reviewers assess novelty, methodological rigour and the robustness of the climate or oceanographic interpretation. Reviewers must disclose any recent collaboration or shared funding with the authors.',
  },
  {
    id: 'pol_os_data',
    tenantId: 'ten_ocean',
    journalId: 'jr_ocean',
    title: 'Ocean Science Letters — Research data',
    section: 'Data policy',
    content:
      'Authors must provide access to the data underlying the analysis, including quality-control procedures and derived products. Where data are subject to national or licensing restrictions, authors should provide a reproducible access request procedure and contact details for the data provider.',
  },
  {
    id: 'pol_vertex_ai',
    tenantId: 'ten_vertex',
    journalId: null,
    title: 'Future Vertex — Editorial AI policy',
    section: 'Responsible AI use',
    content:
      'Future Vertex uses AI only to assist editorial staff with administrative tasks such as reviewer suggestions, policy retrieval and formatting checks. AI must not make editorial decisions. All AI-generated suggestions are reviewed by a human editor, and authors are informed when AI assists with language editing or production.',
  },
  {
    id: 'pol_ocean_ai',
    tenantId: 'ten_ocean',
    journalId: null,
    title: 'Ocean Press — Editorial AI policy',
    section: 'Responsible AI use',
    content:
      'Ocean Press permits AI-assisted copy-editing and reviewer suggestions. AI tools do not participate in editorial decisions. Editors must verify AI outputs against the manuscript and record any substantive AI assistance in the editorial file.',
  },
];
