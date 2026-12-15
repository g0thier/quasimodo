export function spliceContours(mask, start, removed, insert = []) {
  const contours = [...mask.contours]
  contours.splice(start, removed, ...insert.map(({ points }) => points))
  const openContours = (mask.openContours ?? [])
    .filter(index => index < start || index >= start + removed)
    .map(index => index < start ? index : index + insert.length - removed)
  insert.forEach(({ open }, index) => {
    if (open) openContours.push(start + index)
  })
  const updated = { ...mask, contours }
  if (openContours.length) updated.openContours = openContours.sort((a, b) => a - b)
  else delete updated.openContours
  return updated
}
