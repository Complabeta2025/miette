/** Active le retrait libre et désactive la génération des tournées. */
export const basketsEnabled = (): boolean => process.env.BASKETS_ENABLED === "true";

/** La prévision des invendus est désactivée par défaut. */
export const forecastEnabled = (): boolean => process.env.FORECAST_ENABLED === "true";
