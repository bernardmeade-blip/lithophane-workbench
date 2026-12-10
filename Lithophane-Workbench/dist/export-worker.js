"use strict";
importScripts("mesh.js");
self.onmessage = ({data}) => {
  try {
    const buffer=PanelMesh.encode(data.model,data.rgba,data.tone);
    self.postMessage({buffer},[buffer]);
  } catch (error) { self.postMessage({error:error.message}); }
};
