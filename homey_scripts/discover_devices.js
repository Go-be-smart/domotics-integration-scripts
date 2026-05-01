const devices = await Homey.devices.getDevices();

for (const device of Object.values(devices)) {
  console.log(`\n--- ${device.name} (${device.driverUri}) ---`);
  const caps = device.capabilitiesObj || {};
  for (const [capId, cap] of Object.entries(caps)) {
    console.log(`  ${capId}: ${cap.value}`);
  }
}
