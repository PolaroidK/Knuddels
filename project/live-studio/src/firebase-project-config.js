"use strict";

const { createUserError } = require("./user-errors");

const fs = require("node:fs/promises");
const FIXED_FIREBASE_PROJECT_ID = "radio-mischwerk";

function validateFirebaseProjectConfig(config) {
  const apiKey = typeof config?.apiKey === "string" ? config.apiKey.trim() : "";
  const projectId =
    typeof config?.projectId === "string" ? config.projectId.trim() : "";
  if (
    apiKey.length < 20 ||
    apiKey.length > 128 ||
    !/^[A-Za-z0-9_-]+$/.test(apiKey) ||
    !/^[a-z0-9-]{4,128}$/.test(projectId)
  )
    throw createUserError("Die Firebase-Projektkonfiguration ist ungültig.");
  if (projectId !== FIXED_FIREBASE_PROJECT_ID)
    throw createUserError(
      "Die Firebase-Projektkonfiguration gehört nicht zum festen Mischwerk-Projekt.",
    );
  return { apiKey, projectId };
}

async function readFirebaseProjectConfig(configPath) {
  let config;
  try {
    config = JSON.parse(await fs.readFile(configPath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return { apiKey: "", projectId: "" };
    throw createUserError(
      "Die Firebase-Projektkonfiguration konnte nicht gelesen werden.",
    );
  }
  if (!config?.apiKey && !config?.projectId)
    return { apiKey: "", projectId: "" };
  return validateFirebaseProjectConfig(config);
}

module.exports = {
  FIXED_FIREBASE_PROJECT_ID,
  readFirebaseProjectConfig,
  validateFirebaseProjectConfig,
};
