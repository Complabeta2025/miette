/**
 * Interrupteurs fonctionnels côté serveur.
 * La prévision des invendus est désactivée par défaut (pilote : collecte uniquement).
 * Elle ne s'active que si FORECAST_ENABLED vaut exactement "true".
 */
export const forecastEnabled = (): boolean => process.env.FORECAST_ENABLED === "true";
