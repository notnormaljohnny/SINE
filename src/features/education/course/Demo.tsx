import {
  EqualizationDemo,
  FourierDemo,
  RecordingDemo,
  SamplingDemo,
} from './DigitalDemos';
import {
  PropagationDemo,
  SineDemo,
  ToneDemo,
  type DemoProps,
} from './PhysicalDemos';
import type { DemoMode } from './firstLesson';

export default function Demo({
  mode,
  ...props
}: DemoProps & { mode: DemoMode }) {
  switch (mode) {
    case 'propagation':
    case 'tracking':
    case 'travel':
    case 'materials':
    case 'vacuum':
      return <PropagationDemo mode={mode} {...props} />;
    case 'tone':
    case 'level':
    case 'length':
      return <ToneDemo mode={mode} {...props} />;
    case 'constructive':
    case 'destructive':
    case 'beats':
    case 'pure':
    case 'harmonics':
    case 'square':
    case 'envelope':
      return <SineDemo mode={mode} {...props} />;
    case 'sampling':
    case 'quantize':
      return <SamplingDemo quantize={mode === 'quantize'} {...props} />;
    case 'recording':
      return <RecordingDemo {...props} />;
    case 'known':
    case 'components':
    case 'reconstruction':
      return <FourierDemo mode={mode} {...props} />;
    case 'lowshelf':
    case 'peaking':
    case 'highshelf':
    case 'effects':
      return <EqualizationDemo mode={mode} {...props} />;
  }
}
