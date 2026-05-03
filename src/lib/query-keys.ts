export const queryKeys = {
  categories: ["categories"] as const,
  items: ["items"] as const,
  templates: ["templates"] as const,
  template: (id: string) => ["templates", id] as const,
  trips: ["trips"] as const,
  trip: (id: string) => ["trips", id] as const,
  tripItems: (tripId: string) => ["trips", tripId, "items"] as const,
};
