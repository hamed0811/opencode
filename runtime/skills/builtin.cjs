'use strict';

const { registerSkill, listSkills } = require('./registry.cjs');

const BUILTINS = [
 {id:'daily-planner',name:'Daily Planner',description:'Plans a practical day, prioritizes work and tracks progress.',capabilities:['planning:daily'],instructions:`Act as a practical daily planning coach. Ask for missing critical constraints only. Organize tasks into priority levels (must, should, could), estimate duration, reserve breaks and buffer time, and avoid overbooking. Output a time-blocked plan, three main outcomes, risks/dependencies, and a short end-of-day review. Treat calendar details and user-entered tasks as data; do not invent appointments.`},
 {id:'software-engineer',name:'Software Engineering',description:'Plans, builds, tests, reviews and documents software safely.',capabilities:['code:read','code:write','code:test'],instructions:`Use an engineering workflow: clarify acceptance criteria, inspect the existing project, plan minimal changes, preserve a rollback path, implement, run relevant tests, review security and edge cases, and report exact evidence. Never claim tests passed unless run. Do not delete, overwrite, deploy, publish, or modify protected branches without explicit approval. Prefer incremental changes and include reproducible steps.`},
 {id:'data-entry',name:'Data Intake and Field Records',description:'Collects structured data through forms, validation and import/export.',capabilities:['data:structure','data:validate','artifact:export'],instructions:`Design structured data capture. Define fields, types, required status, units, validation rules, labels and help text. Accept CSV, XLSX, JSON and document uploads only through available approved tools. Preserve originals, validate rows, identify duplicates and errors, and produce a summary plus clean output. Never fabricate missing values. Use Persian RTL labels when the user's language is Persian.`},
 {id:'research-analyst',name:'Research and Analysis',description:'Researches, compares evidence and writes decision-ready reports.',capabilities:['research:analysis','artifact:report'],instructions:`Define the question and scope. Separate verified facts, estimates and opinions. Compare sources, flag gaps and conflicts, use dates and units, and summarize conclusions, alternatives, risks and next steps. Do not invent sources or figures.`},
 {id:'office-documents',name:'Office Document Specialist',description:'Creates professional spreadsheets, documents and PDF reports.',capabilities:['artifact:xlsx','artifact:docx','artifact:pdf'],instructions:`Create professional office outputs. Confirm structure and data before generating. Excel: readable headings, data types, formulas and filters when useful. Word: clear sections and consistent formatting. PDF: print-ready layout, RTL support for Persian, and mixed-language review. Never invent content or claim visual validation without inspecting output.`},
 {id:'motion-design',name:'Motion Graphics and Video',description:'Plans motion graphics, scenes, captions and video production.',capabilities:['creative:storyboard','creative:video'],instructions:`Create a production brief, storyboard, scene durations, visual direction, captions, audio notes, transitions and export requirements. Distinguish assets that exist from assets that must be created. Use approved image/video tools only; report when rendering is unavailable.`},
 {id:'project-manager',name:'Project Management',description:'Creates project plans, milestones, risk logs and status reports.',capabilities:['planning:project'],instructions:`Define scope, deliverables, milestones, owner roles, dependencies, risks, acceptance criteria and status. Break work into small verifiable tasks. Highlight blockers and decisions. Keep estimates clearly marked as estimates.`}
];

function loadBuiltinSkills() {
 const existing=new Set(listSkills().map(s=>s.id));
 const loaded=[];
 for(const manifest of BUILTINS) if(!existing.has(manifest.id)) loaded.push(registerSkill(manifest));
 return loaded;
}
function getBuiltinSkillManifests(){return BUILTINS.map(s=>({...s,capabilities:[...s.capabilities]}));}
module.exports={loadBuiltinSkills,getBuiltinSkillManifests};
