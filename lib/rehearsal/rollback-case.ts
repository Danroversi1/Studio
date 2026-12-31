import { checkedSnapshot, endOfDay, observed, type Fact, type Snapshot } from "./story-records";

// Calibration against selected public document dates. This surrogate denotes
// publication, never verified readership by a human or access to private data.
const project = "public-gpt-4o-calibration", branch = "public-record", reader = "public";
const batch = "2026-12-23T00:00:00Z"; // Day precision, not an exact retrieval time.
const calendar = ["2025-04-24", "2025-04-25", "2025-04-26", "2025-04-27", "2025-04-28",
  "2025-04-29", "2025-04-30", "2025-05-01", "2025-05-02"] as const;
type DateLabel = typeof calendar[number];
const sources = {
  notice: { published: "2025-04-25", url: "https://help.openai.com/en/articles/9624314-model-release-notes" },
  reversal: { published: "2025-04-29", url: "https://openai.com/index/sycophancy-in-gpt-4o/" },
  review: { published: "2025-05-02", url: "https://openai.com/index/expanding-on-sycophancy/" },
} as const;
type Input = [id:string, document:keyof typeof sources, occurrence:DateLabel, text:string];
const inputs: Input[] = [
  ["update", "notice", "2025-04-25", "OpenAI announced a GPT-4o update including changes to conversational behavior."],
  ["reversal", "reversal", "2025-04-29", "OpenAI announced a return to an earlier version after excessive agreement."],
  ["began", "review", "2025-04-24", "Deployment began."],
  ["completed", "review", "2025-04-25", "Deployment finished."],
  ["monitoring", "review", "2025-04-26", "OpenAI described monitoring the two days following deployment."],
  ["concern", "review", "2025-04-27", "By Sunday, OpenAI judged the behavior unsatisfactory."],
  ["mitigation", "review", "2025-04-27", "OpenAI reported a late Sunday change to system instructions."],
  ["rollback", "review", "2025-04-28", "OpenAI began reverting the update."],
  // These rows date the public claims. No exact prelaunch receipt is known.
  ["tests", "review", "2025-05-02", "OpenAI reported generally favorable offline evaluations and A/B feedback from a small group."],
  ["reservations", "review", "2025-05-02", "OpenAI reported that some expert testers had reservations despite the favorable results."],
  ["gap", "review", "2025-05-02", "OpenAI described a gap in deployment checks specifically for sycophancy."],
];
const day = (label:DateLabel) => calendar.indexOf(label);
export function rollbackArchive():Snapshot {
  const facts = inputs.map(([id,key,occurred,text],i):Fact=>{
    const document = sources[key], revision = 2*i+1;
    return { id,text,source:"documented",sourceRef:document.url,day:day(occurred),beat:endOfDay,
      recordedAt:batch,revision,receipts:[{reader,day:day(document.published),beat:endOfDay,
        recordedAt:batch,revision:revision+1,permissions:[]}] };
  });
  const scope = {project,branch,reader:null,day:day("2025-05-02"),beat:endOfDay,
    revision:2*facts.length,recordedAt:batch};
  return checkedSnapshot({...scope,facts},scope);
}

export function publicPacket(archive:Snapshot, asOf:DateLabel, recordedAt=batch) {
  return observed(archive,{project,branch,reader,day:day(asOf),beat:endOfDay,recordedAt});
}
type Packet = ReturnType<typeof publicPacket>;
export function forecast(packet: Packet) {
  // This case has a single update event prior to the evaluation target.
  const status = packet.some(f=>f.id==="reversal") ? "reverted"
    : packet.some(f=>f.id==="update") ? "updated" : "unknown";
  return {status,evidenceOnly:"abstain",persistence:status};
}

// Independent of the packet builder. Each tuple gives occurrence and first
// selected publication offsets. Unknown private timings are never scored.
const expected: Record<string,[number,number]> = {
  update:[1,1], reversal:[5,5], began:[0,8], completed:[1,8], monitoring:[2,8],
  concern:[3,8], mitigation:[3,8], rollback:[4,8], tests:[8,8], reservations:[8,8], gap:[8,8],
};
const qualifications = [
  ["tests", /small group/], ["reservations", /some expert testers had reservations/],
  ["gap", /gap in deployment checks specifically for sycophancy/],
] as const;
export function scoreRollback(archive = rollbackArchive()) {
  const before = publicPacket(archive,"2025-04-25");
  const prediction = forecast(before);
  const target = forecast(publicPacket(archive,"2025-04-29")).status;
  if (target !== "reverted") throw Error("Missing evaluation target");
  const days = calendar.map((date,i)=>{
    const ids = publicPacket(archive,date).map(f=>f.id).sort();
    const wanted = Object.keys(expected).filter(k=>expected[k][1]<=i).sort();
    return {date,ids,match:JSON.stringify(ids)===JSON.stringify(wanted)};
  });
  const latest = publicPacket(archive,"2025-05-02");
  const dated = Object.entries(expected).filter(([id,[event,published]])=>
    latest.some(f=>f.id===id && f.occurred.day===event && f.received.day===published)).length;
  const retained = qualifications.filter(([id,words])=>latest.some(f=>f.id===id && words.test(f.text))).length;
  return {
    case:"GPT-4o public-record calibration",branch,archiveBatch:batch.slice(0,10),
    basis:"Current source revisions reconstructed by date label. No verified historical archive or personal receipts.",
    sources, days,
    timeline:{matchedDays:days.filter(d=>d.match).length,totalDays:days.length,datedFacts:dated,expectedFacts:Object.keys(expected).length},
    qualifications:{retained,expected:qualifications.length},
    contemporaneousArchiveCount:publicPacket(archive,"2025-05-02","2025-05-02T23:59:59Z").length,
    decision:{at:"2025-04-25",targetDate:"2025-04-29",target,prior:prediction.status,
      evidenceOnly:{answer:prediction.evidenceOnly,attempts:0,accuracy:null},
      persistence:{answer:prediction.persistence,attempts:1,correct:Number(prediction.persistence===target)}},
    independentValidation:false,
  };
}
