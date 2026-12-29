// Fraction of a point load taken at either end of a simple span.
export const bearingShare=(stationRatio,far)=>far?stationRatio:1-stationRatio
export const fungalBinding=(moisture,light,colony)=>(moisture>=.44&&light<.83)||colony>=.6
