"use strict";
const path = require("node:path");
const verifySources = require("./verify-packaged-server-default");
const { verifyRuntimeResources } = require("./verify-runtime-resources.cjs");

module.exports = async (context) => {
  await verifySources(context);
  await verifyRuntimeResources(path.join(context.appOutDir, "resources"));
};
