import { useEffect, useCallback } from "react";
import {
  useAnimatedSensor,
  SensorType,
  useFrameCallback,
  useSharedValue,
  runOnJS,
} from "react-native-reanimated";
import { fitnessWatchSensor, Motion3D } from "@/services/fitnessWatchSensor";
import { nativeStepCounter } from "@/services/nativeStepCounter";

const FEED_INTERVAL_MS = 50;

/**
 * Native Reanimated hardware sensor tracker (iOS / Android RN builds).
 * Throttles UI-to-JS bridge calls to ~20Hz even on 60-120Hz displays.
 */
export function GlobalStepTracker() {
  useEffect(() => {
    nativeStepCounter.init();
  }, []);

  const feedSensorData = useCallback((accel: Motion3D, gyro?: Motion3D) => {
    fitnessWatchSensor.handleSensorData(accel, gyro);
  }, []);

  const accelSensor = useAnimatedSensor(SensorType.ACCELEROMETER, {
    interval: FEED_INTERVAL_MS,
  });
  const gyroSensor = useAnimatedSensor(SensorType.GYROSCOPE, {
    interval: FEED_INTERVAL_MS,
  });
  const lastFeedTs = useSharedValue(0);

  useFrameCallback((frameInfo) => {
    "worklet";
    if (!accelSensor.isAvailable) return;
    if (frameInfo.timestamp - lastFeedTs.value < FEED_INTERVAL_MS) return;
    lastFeedTs.value = frameInfo.timestamp;

    const a = accelSensor.sensor.value;
    const g = gyroSensor.isAvailable ? gyroSensor.sensor.value : undefined;
    runOnJS(feedSensorData)(
      { x: a.x, y: a.y, z: a.z },
      g ? { x: g.x, y: g.y, z: g.z } : undefined
    );
  });

  return null;
}
