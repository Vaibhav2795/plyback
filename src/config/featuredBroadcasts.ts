// Broadcasts pinned to the top of /live's Tournaments tab, whatever their tier: by Lichess tour id,
// or by a keyword in the tour's name (case doesn't matter). Edit freely; no other code changes.
//
// Keywords match anywhere in the name, so keep them specific: "World Chess Championship" pins
// the World Championship (and the Women's), where "World Championship" would also pin every
// "Freestyle Chess World Championship … Qualifier".

export const FEATURED_BROADCASTS: { ids: string[]; keywords: string[] } = {
  ids: [],
  keywords: ['World Chess Championship', 'Candidates', 'Tata Steel'],
};
