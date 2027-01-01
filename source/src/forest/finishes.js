// Physical parameters shared by the offline producer and the GPU shader.
// Roughness is perceptual. Values are unitless apart from the repeat length.
export const finishes = {
  bark:     {roughness:.86, metallic:0, relief:.035, repeat:2.4},
  leaf:     {roughness:.52, metallic:0, transmission:.46, repeat:.32},
  moss:     {roughness:.94, metallic:0, relief:.012, repeat:.21},
  mycelium: {roughness:.64, metallic:0, relief:.019, wet:.28, repeat:.72},
  water:    {roughness:.20, metallic:0, repeat:3.7},
  fungi:    {roughness:.43, metallic:0, transmission:.24, repeat:.58},
  timber:   {roughness:.62, metallic:0, relief:.004, repeat:1.8},
  hemp:     {roughness:.91, metallic:0, relief:.002, repeat:.045},
  fabric:   {roughness:.79, metallic:0, sheen:.19, repeat:.055},
  bronze:   {roughness:.31, metallic:.94, repeat:.34},
  steel:    {roughness:.32, metallic:.91, repeat:1.9},
  glass:    {roughness:.19, metallic:0, repeat:1.7},
  ceramic:  {roughness:.57, metallic:.02, repeat:.54},
  stone:    {roughness:.83, metallic:0, relief:.009, repeat:1.25},
  verdigris:{roughness:.77, metallic:.09, repeat:.66}
};
export const levels=[0,1,2];
export const budget={uploads:4194304, rimBytes:2097152, textureBytes:268435456, maxResident:42};
