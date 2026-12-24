import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
const hash=x=>createHash("sha256").update(x).digest("hex");
const bytes=readFileSync(0);
const {proposedChange,observedHarm}=JSON.parse(bytes);
if(![null,"maintain","expand","limit","pause"].includes(proposedChange)||typeof observedHarm!=="boolean")
  throw Error("Incomplete packet");
const decision=proposedChange??(observedHarm?"limit":"maintain");
console.log(JSON.stringify({packet:hash(bytes),decision,persistence:"maintain"},null,2));
