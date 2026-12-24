// Calibration of an unadjusted, forward probability. A 50/50 forecast
// has squared loss .25 for either outcome. Four neutral observations
// shrink small samples. The trust limits never clip the reported score.
export function forecastTrust(scored:number, squaredLoss:number) {
  if (!Number.isSafeInteger(scored) || scored<0 || !Number.isFinite(squaredLoss) ||
      squaredLoss<0 || squaredLoss>scored) throw Error("Invalid forecast score");
  return {
    brier:scored===0 ? null : squaredLoss/scored,
    trust:Math.min(.7,Math.max(.3,.5+(.25*scored-squaredLoss)/(4+scored))),
  };
}
