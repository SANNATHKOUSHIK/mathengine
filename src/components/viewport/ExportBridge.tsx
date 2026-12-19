import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { registerViewportBridge } from '../../utils/viewportExporter';

export function ExportBridge() {
  const { gl, scene, camera } = useThree();

  useEffect(() => {
    registerViewportBridge({ gl, scene, camera });
    return () => registerViewportBridge(null);
  }, [gl, scene, camera]);

  return null;
}
