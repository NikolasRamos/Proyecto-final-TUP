export function completeLeagueSections(firstSection, idsKey) {
  const pairs = firstSection.slots.map(({ kind, [idsKey]: ids }) => [
    ids[0],
    kind === "bye" ? null : ids[1],
  ]);
  const count = pairs.length;
  if (count < 2) return [firstSection];

  // Opposite positions in this rotation reproduce the saved opening pairs.
  const entrants = [
    ...pairs.map(([first]) => first),
    ...pairs.map(([, second]) => second).reverse(),
  ];
  const sections = [firstSection];

  for (let round = 1; round < entrants.length - 1; round += 1) {
    entrants.splice(1, 0, entrants.pop());
    const slots = [];
    for (let position = 0; position < count; position += 1) {
      const first = entrants[position];
      const second = entrants[entrants.length - 1 - position];
      slots.push(
        first === null || second === null
          ? { kind: "bye", [idsKey]: [first ?? second] }
          : { kind: "match", [idsKey]: [first, second] },
      );
    }
    sections.push({ title: `Fecha ${round + 1}`, slots });
  }
  return sections;
}

export function withLeagueFixture(draw) {
  if (draw.format !== "league" || draw.sections.length !== 1) return draw;
  return {
    ...draw,
    sections: completeLeagueSections(
      draw.sections[0],
      "teams" in draw ? "teamIds" : "participantIds",
    ),
  };
}
