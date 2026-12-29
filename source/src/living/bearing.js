// Fraction of a point load taken at either end of a simple span.
export const bearingShare=(stationRatio,far)=>far?stationRatio:1-stationRatio
