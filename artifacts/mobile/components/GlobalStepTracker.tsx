import React, { useEffect, useCallback } from "react";
import { Platform } from "react-native";
import {
  useAnimatedSensor,
  SensorType,
  useFrameCallback,
  runOnJS,
} from "react-native-reanimated";
import {
  fitnessWatchSensor,
  Motion3D,
} from "@/services/fitnessWatchSensor";
import { nativeStepCounter } from "@/services/nativeStepCounter";

const IS_WEB = Platform.OS === "web";

/**
 * Web/Capacitor step tracker: connects the native Android 24/7 StepCounter
 * foreground service without spinning a 60fps Reanimated requestAnimationFrame
 * loop on the JS thread (DeviceMotion fallback is already handled by
 * fitnessWatchSensor).
 */
function GlobalStepTrackerWeb() {
  useEffect(() => {
    nativeStepCounter.init();
  }, []);

  return null;
}

/**
 * Native Reanimated hardware sensor tracker (iOS / Android RN builds).
 */
function GlobalStepTrackerNative() {
  useEffect(() => {
    nativeStepCounter.init();
  }, []);

  const feedSensorData = useCallback((accel: Motion3D, gyro?: Motion3D) => {
    fitnessWatchSensor.handleSensorData(accel, gyro);
  }, []);

  const accelSensor = useAnimatedSensor(SensorType.ACCELEROMETER, {
    interval: 50,
  });
  const gyroSensor = useAnimatedSensor(SensorType.GYROSCOPE, {
    interval: 50,
  });

  useFrameCallback(() => {
    "worklet";
    if (accelSensor.isAvailable) {
      const a = accelSensor.sensor.value;
      const g = gyroSensor.isAvailable ? gyroSensor.sensor.value : undefined;
      runOnJS(feedSensorData)(
        { x: a.x, y: a.y, z: a.z },
        g ? { x: g.x, y: g.y, z: g.z } : undefined
      );
    }
  });

  return null;
}

/**
 * GLOBAL CONTINUOUS STEP TRACKER
 */
export function GlobalStepTracker() {
  return IS_WEB ? <GlobalStepTrackerWeb /> : <GlobalStepTrackerNative />;
}
