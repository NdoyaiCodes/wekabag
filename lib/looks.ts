// Display choices kept in cookies. Cookies can hold anything, so unknown values fall back to the default.
export const glassOf = (value?: string) => (value === "liquid" || value === "solid" ? value : "frosted");
export const skyChoices: [string, string][] = [
  ["live", "Live"], ["clear", "Clear"], ["cloud", "Clouds"], ["rain", "Rain"], ["storm", "Storm"], ["snow", "Snow"], ["fog", "Fog"],
];
