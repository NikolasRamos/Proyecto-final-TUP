export function pairFirstRound(
  teamIds,
  { byeCount = teamIds.length % 2 } = {},
) {
  const slots = teamIds.slice(0, byeCount).map((id) => ({
    kind: "bye",
    teamIds: [id],
  }));

  for (let index = byeCount; index < teamIds.length; index += 2) {
    slots.push({ kind: "match", teamIds: teamIds.slice(index, index + 2) });
  }

  return slots;
}
