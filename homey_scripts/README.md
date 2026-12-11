# Sending Heat Pump Data from Homey to GBS Dashboard

This guide walks you through setting up automatic data posting from your Homey heat pump devices to the GBS Dashboard backend.

## Prerequisites

- A Homey with heat pump sensors already paired
- A GBS Dashboard account with a device API key (`hdp_...`)

---

## Step 1: Open HomeyScript

1. Install HomeyScript from the official apps. 
2. Go to [my.homey.app](https://my.homey.app) in your browser
3. Navigate to `</>` in the left sidebar
4. Choose `+` **New HomeyScript**

---

## Step 2: Discover Your Device Names and Capability IDs

Before setting up the main script, you need to find the exact device names and capability IDs that Homey uses for your heat pump sensors.

1. Create a new HomeyScript and paste the contents of `discover_devices.js`
2. Click **Run**
3. Check the **log output** at the bottom of the screen

You will see output like:

```
--- Heatpump HP1 (homey:app:com.brand.heatpump) ---
  measure_temperature: 21.5
  measure_temperature.outside: 7.2
  measure_temperature.water_out: 42.1
  measure_temperature.water_in: 38.4
  measure_power: 1.2

--- Heatpump Thermostat (homey:app:com.brand.thermostat) ---
  measure_temperature: 20.8
  target_temperature: 21.0
```

Note down:
- The **exact device name** (e.g. `Heatpump HP1`) — spelling and capitalisation must match exactly
- The **capability ID** for each sensor value you need (e.g. `measure_temperature.outside`)

---

## Step 3: Set Up the Main Script

1. Create a new HomeyScript and paste the contents of `send_data_to_backend.js`
2. Update the **device names and capability IDs** in the section marked `UPDATE THESE`:

```javascript
// === UPDATE THESE to match your Homey device names and capability IDs ===
const indoorTemp     = getVal('Heatpump Thermostat', 'measure_temperature');
const outdoorTemp    = getVal('Heatpump HP1',        'measure_temperature.outside');
const supplyTemp     = getVal('Heatpump HP1',        'measure_temperature.water_out');
const returnTemp     = getVal('Heatpump HP1',        'measure_temperature.water_in');
const flowRate       = getVal('Heatpump Flowmeter',  'measure_flow');
const powerIn        = getVal('Heatpump HP1',        'measure_power');
const heatOut        = getVal('Heatpump HP1',        'measure_power.heat_output');
const indoorSetpoint = getVal('Heatpump Thermostat', 'target_temperature');
// =========================================================================
```

Replace the device names and capability IDs with the values you found in Step 2.

3. Update the **API key** at the bottom of the payload section with your device's API key:

```javascript
api_key: "hdp_your_api_key_here"
```

4. Click **Run** once to verify it works — check the log for `Posted successfully`. If you see an API error, the log will show the response body to help debug.

5. Give the script a clear name (e.g. `Send heatpump data to GBS`) and save it.

---

## Step 4: Create a Flow to Run Every 5 Minutes

1. In [my.homey.app](https://my.homey.app), go to **Flows**
2. Click **Create Flow**
3. Set up the flow:
   - **When**: Search for "Every" and select the **"Every X minutes"** time trigger — set it to **5 minutes**
   - **Then**: Search for "HomeyScript" and select **"Run a script"** — choose your script from Step 3
4. Give the flow a name (e.g. `Post heatpump data every 5 min`) and save it

The flow will now run your script every 5 minutes, posting sensor data to the GBS Dashboard backend.

---

## Field Reference

| Script field         | What it represents                             | Typical capability ID                    |
|----------------------|------------------------------------------------|------------------------------------------|
| `indoor_temp`        | Room temperature from thermostat               | `measure_temperature`                    |
| `indoor_setpoint`    | Target room temperature from thermostat        | `target_temperature`                     |
| `outdoor_temp`       | Outside air temperature                        | `measure_temperature.outside`            |
| `supply_temp`        | Water temperature leaving the heat pump        | `measure_temperature.water_out`          |
| `supply_setpoint`    | Target supply water temperature                | `target_temperature.water_out`           |
| `return_temp`        | Water temperature returning to heat pump       | `measure_temperature.water_in`           |
| `flow_rate_lmin`     | Water flow rate in L/min                       | `measure_flow`                           |
| `power_in_kw`        | Electrical power consumed (kW)                 | `measure_power`                          |
| `heat_out_kw`        | Thermal power output (kW)                      | `measure_power.heat_output`              |
| `hot_water_temp`     | Domestic hot water tank temperature            | `measure_temperature.hot_water`          |
| `hot_water_setpoint` | Target hot water temperature                   | `target_temperature.hot_water`           |
| `hot_water_flag`     | True when heat pump is in DHW mode             | `hot_water_mode` (boolean)               |
| `cooling_flag`       | True when heat pump is in cooling mode         | `cooling_mode` (boolean)                 |
| `brine_in_temp`      | Brine/ground loop inlet temperature            | `measure_temperature.brine_in`           |
| `brine_out_temp`     | Brine/ground loop outlet temperature           | `measure_temperature.brine_out`          |
| `brine_flow_rate`    | Brine circuit flow rate                        | `measure_flow.brine`                     |
| `compressor_freq`    | Compressor frequency (Hz)                      | `measure_frequency.compressor`           |
| `hot_gas_temp`       | Refrigerant hot gas (discharge) temperature    | `measure_temperature.hot_gas`            |
| `liquid_line_temp`   | Refrigerant liquid line temperature            | `measure_temperature.liquid_line`        |
| `suction_gas_temp`   | Refrigerant suction gas temperature            | `measure_temperature.suction_gas`        |
| `condensor_out_temp` | Refrigerant condenser outlet temperature       | `measure_temperature.condensor_out`      |
| `total_energy_in_heating_kwh`  | Cumulative electrical energy input for heating | `meter_power.energy_in_heating`  |
| `total_energy_in_dhw_kwh`     | Cumulative electrical energy input for DHW     | `meter_power.energy_in_dhw`      |
| `total_energy_out_heating_kwh` | Cumulative thermal energy output for heating  | `meter_power.energy_out_heating` |
| `total_energy_out_dhw_kwh`    | Cumulative thermal energy output for DHW       | `meter_power.energy_out_dhw`     |

Any field set to `null` (device or capability not found) is ignored by the backend — the backend will compute what it can from the available data. The capability IDs above are examples; use `discover_devices.js` to find the exact IDs for your specific heat pump integration.
