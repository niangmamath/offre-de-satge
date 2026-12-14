// Compétences citées dans une annonce, repérées SANS IA : une liste de
// compétences et outils courants, cherchés comme mots entiers dans le texte.
// Rien n'est déduit ni inventé : une compétence n'apparaît que si elle est
// écrite dans l'annonce. Volontairement absents : les mots ambigus (« R »,
// « C », « Go », « Tableau », « Sage »…) qui donneraient des faux positifs.

const LISTE: [libelle: string, ...variantes: string[]][] = [
  // Data / IA
  ["Python"], ["SQL"], ["Power BI", "powerbi"], ["Excel"], ["VBA"], ["DAX"],
  ["Machine Learning", "apprentissage automatique"], ["Deep Learning"], ["Data Science"], ["Big Data"],
  ["IA générative", "genai", "gen ai", "generative ai"], ["LLM", "llms"], ["NLP"], ["Computer Vision", "vision par ordinateur"],
  ["TensorFlow"], ["PyTorch"], ["Pandas"], ["Scikit-learn", "sklearn"], ["Spark", "pyspark"], ["Hadoop"],
  ["ETL"], ["Talend"], ["Databricks"], ["Snowflake"], ["Looker"], ["Qlik", "qlikview", "qlik sense"], ["Data Warehouse", "datawarehouse"],
  ["Statistiques"],
  // Développement
  ["JavaScript"], ["TypeScript"], ["Java"], ["PHP"], ["C#"], ["C++"], [".NET", "dotnet", "asp.net"], ["Kotlin"], ["Swift"],
  ["Dart"], ["Flutter"], ["React Native"], ["React", "react.js", "reactjs"], ["Angular"], ["Vue.js", "vuejs"], ["Next.js", "nextjs"],
  ["Node.js", "nodejs"], ["Express"], ["Django"], ["Flask"], ["FastAPI"], ["Spring Boot", "springboot"], ["Spring"], ["Laravel"], ["Symfony"],
  ["HTML"], ["CSS"], ["Android"], ["iOS"], ["API REST", "rest api", "api rest", "restful"], ["GraphQL"], ["Microservices"],
  ["MongoDB"], ["PostgreSQL", "postgres"], ["MySQL"], ["Oracle"], ["SQL Server"], ["Redis"],
  ["Git"], ["GitHub"], ["GitLab"], ["Linux"], ["Docker"], ["Kubernetes"], ["DevOps"], ["CI/CD"], ["Jenkins"], ["Terraform"],
  ["AWS"], ["Azure"], ["GCP", "google cloud"], ["Cloud"], ["Cybersécurité", "cyber sécurité", "cybersecurity", "sécurité informatique"],
  ["Réseaux informatiques", "réseau informatique", "administration réseau", "administration des réseaux", "networking"], ["ServiceNow"], ["ITIL"], ["SAP"], ["Odoo"], ["Salesforce"], ["Dynamics 365", "microsoft dynamics"],
  ["Jira"], ["Scrum"], ["Agile"], ["UML"], ["Selenium"], ["Tests unitaires", "unit tests"],
  // Ingénierie / industrie
  ["AutoCAD"], ["SolidWorks"], ["CATIA"], ["MATLAB"], ["Simulink"], ["Revit"], ["ANSYS"], ["Arduino"], ["Automates", "automate programmable", "plc"],
  ["Lean", "lean manufacturing"], ["Six Sigma", "lean six sigma"], ["Kaizen"], ["AMDEC", "fmea"], ["5S"], ["SMED"], ["TPM"],
  ["ISO 9001"], ["HSE", "qhse"], ["Maintenance"], ["Supply Chain"], ["Logistique"], ["Achats"], ["Gestion de stock", "gestion des stocks"],
  // Gestion / finance
  ["Audit"], ["Contrôle de gestion"], ["Comptabilité"], ["Fiscalité"], ["Consolidation"], ["IFRS"], ["Trésorerie"], ["Reporting"],
  ["Analyse financière"], ["Paie"], ["Recrutement"], ["Marketing digital", "digital marketing"], ["SEO"], ["SEA"], ["Google Ads"],
  ["Community management", "community manager"], ["Réseaux sociaux", "social media"], ["CRM"], ["Content marketing", "marketing de contenu"],
  ["Figma"], ["Photoshop"], ["Illustrator"], ["Canva"], ["Adobe Premiere", "premiere pro"], ["Gestion de projet", "project management"],
  ["Prospection"], ["Négociation"], ["Relation client"],
  // Langues
  ["Anglais", "english"], ["Espagnol", "spanish"], ["Allemand", "german"], ["Arabe"],
];

const norm = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

const echapper = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

// Mot entier : pas de lettre/chiffre (ni +, #) collé avant ou après, pour
// ne pas trouver « java » dans « javascript » ni « sap » dans « sapeur ».
const MOTIFS = LISTE.map(([libelle, ...variantes]) => ({
  libelle,
  re: new RegExp(
    `(?<![a-z0-9+#])(?:${[libelle, ...variantes].map((v) => echapper(norm(v))).join("|")})(?![a-z0-9+#])`,
    "i"
  ),
}));

/** Compétences écrites dans le texte, dans l'ordre de la liste (au plus `max`). */
export function competencesCitees(texte: string, max = 14): string[] {
  const t = norm(texte);
  const trouvees: string[] = [];
  for (const m of MOTIFS) {
    if (m.re.test(t)) trouvees.push(m.libelle);
    if (trouvees.length >= max) break;
  }
  // « React Native » trouvé : « React » seul est redondant.
  return trouvees.filter((c) => !(c === "React" && trouvees.includes("React Native")));
}
