import { ColorControls } from '../../../preset-editor/Controls.jsx'

export function SolidProperties({ layer, onChange }) {
  return <ColorControls value={layer.rgb} onChange={rgb => onChange({ rgb })} />
}
