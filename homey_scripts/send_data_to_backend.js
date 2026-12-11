const devices = await Homey.devices.getDevices();

// Helper: find a device by its name in Homey
function findDevice(name) {
  return Object.values(devices).find(d => d.name === name);
}

// Helper: safely read a capability value
function getVal(deviceName, capability) {
  const device = findDevice(deviceName);
  if (!device) { console.log(`Device not found: ${deviceName}`); return null; }
  const cap = device.capabilitiesObj && device.capabilitiesObj[capability];
  if (cap === undefined) { console.log(`Capability not found: ${capability} on ${deviceName}`); return null; }
  return cap.value ?? null;
}

// === UPDATE THESE to match your Homey device names and capability IDs ===
// Use discover_devices.js to find the exact names and capability IDs.
// Remove any lines for sensors you don't have — null values are ignored by the backend.
const indoorTemp        = getVal('Heatpump Thermostat', 'measure_temperature');
const indoorSetpoint    = getVal('Heatpump Thermostat', 'target_temperature');
const outdoorTemp       = getVal('Heatpump HP1',        'measure_temperature.outside');
const supplyTemp        = getVal('Heatpump HP1',        'measure_temperature.water_out');
const supplySetpoint    = getVal('Heatpump HP1',        'target_temperature.water_out');
const returnTemp        = getVal('Heatpump HP1',        'measure_temperature.water_in');
const flowRate          = getVal('Heatpump Flowmeter',  'measure_flow');
const powerIn           = getVal('Heatpump HP1',        'measure_power');
const heatOut           = getVal('Heatpump HP1',        'measure_power.heat_output');
const hotWaterTemp      = getVal('Heatpump HP1',        'measure_temperature.hot_water');
const hotWaterSetpoint  = getVal('Heatpump HP1',        'target_temperature.hot_water');
const hotWaterFlag      = getVal('Heatpump HP1',        'hot_water_mode');      // boolean: true when in DHW mode
const coolingFlag       = getVal('Heatpump HP1',        'cooling_mode');        // boolean: true when in cooling mode
const brineInTemp       = getVal('Heatpump HP1',        'measure_temperature.brine_in');
const brineOutTemp      = getVal('Heatpump HP1',        'measure_temperature.brine_out');
const brineFlowRate     = getVal('Heatpump HP1',        'measure_flow.brine');
const compressorFreq    = getVal('Heatpump HP1',        'measure_frequency.compressor');
const hotGasTemp        = getVal('Heatpump HP1',        'measure_temperature.hot_gas');    // compressor discharge
const liquidLineTemp    = getVal('Heatpump HP1',        'measure_temperature.liquid_line');
const suctionGasTemp    = getVal('Heatpump HP1',        'measure_temperature.suction_gas');
const condensorOutTemp  = getVal('Heatpump HP1',        'measure_temperature.condensor_out');
const totalEnergyInHeating  = getVal('Heatpump HP1',   'meter_power.energy_in_heating');    // cumulative kWh
const totalEnergyInDhw      = getVal('Heatpump HP1',   'meter_power.energy_in_dhw');        // cumulative kWh
const totalEnergyOutHeating = getVal('Heatpump HP1',   'meter_power.energy_out_heating');   // cumulative kWh
const totalEnergyOutDhw     = getVal('Heatpump HP1',   'meter_power.energy_out_dhw');       // cumulative kWh
// =========================================================================

const payload = {
  timestamp:          new Date().toISOString(),
  indoor_temp:        indoorTemp,
  indoor_setpoint:    indoorSetpoint,
  outdoor_temp:       outdoorTemp,
  supply_temp:        supplyTemp,
  supply_setpoint:    supplySetpoint,
  return_temp:        returnTemp,
  flow_rate_lmin:     flowRate,
  power_in_kw:        powerIn,
  heat_out_kw:        heatOut,
  hot_water_temp:     hotWaterTemp,
  hot_water_setpoint: hotWaterSetpoint,
  hot_water_flag:     hotWaterFlag,
  cooling_flag:       coolingFlag,
  brine_in_temp:      brineInTemp,
  brine_out_temp:     brineOutTemp,
  brine_flow_rate:    brineFlowRate,
  compressor_freq:    compressorFreq,
  hot_gas_temp:       hotGasTemp,
  liquid_line_temp:   liquidLineTemp,
  suction_gas_temp:   suctionGasTemp,
  condensor_out_temp: condensorOutTemp,
  total_energy_in_heating_kwh:  totalEnergyInHeating,
  total_energy_in_dhw_kwh:      totalEnergyInDhw,
  total_energy_out_heating_kwh: totalEnergyOutHeating,
  total_energy_out_dhw_kwh:     totalEnergyOutDhw,
  api_key: "hdp_your_api_key_here" // REPLACE with your actual API key
};

console.log('Posting:', JSON.stringify(payload));

const response = await fetch('https://api.app.gobesmart.io/data/', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload)
});

if (!response.ok) {
  const text = await response.text();
  throw new Error(`API error ${response.status}: ${text}`);
}

console.log('Posted successfully');
return true;
