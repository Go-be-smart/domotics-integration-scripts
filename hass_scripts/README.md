# Sending Heat Pump Data from Home Assistant to GBS Dashboard

This guide walks you through setting up automatic data posting from your Home Assistant heat pump sensors to the GBS Dashboard backend.

## Prerequisites

- A running Home Assistant instance with heat pump sensors already integrated
- A GBS Dashboard account with a device API key (`hdp_...`)

---

## Step 1: Find Your Sensor Entity IDs

Before setting up the integration, you need to find the exact entity IDs that Home Assistant uses for your heat pump sensors.

1. In Home Assistant, go to **Developer Tools** → **States**
2. Use the filter box to search for your heat pump sensors (try `heatpump`, `heat_pump`, or your integration name)
3. Note down the **Entity ID** for each sensor value you need (e.g. `sensor.heatpump_hp1_temperature_outside`)

You can also browse **Settings** → **Devices & Services** → click your heat pump integration → **Entities** to see all available sensors.

---

## Step 2: Add the REST Command to configuration.yaml

1. Open your `configuration.yaml` file (usually in `/config/configuration.yaml`)
2. Copy the contents of `configuration.yaml` from this folder and paste it into your file
3. Replace the `sensor.YOUR_*` entity IDs with the ones you found in Step 1
4. Replace the `api_key` value with your device's API key
5. **Remove any lines for sensors you don't have** — the backend ignores `null` values and computes what it can from the available data

### Minimal example

If you only have basic sensors (indoor temp, outdoor temp, supply/return temps, and power), your REST command might look like this:

```yaml
rest_command:
  send_data_to_gbs:
    url: "https://api.app.gobesmart.io/data/"
    method: POST
    headers:
      Content-Type: application/json
    payload: >
      {
        "timestamp": "{{ now().isoformat() }}",
        "indoor_temp": {{ states('sensor.heatpump_thermostat_room_temperature') | float(none) | to_json }},
        "outdoor_temp": {{ states('sensor.heatpump_hp1_temperature_outside') | float(none) | to_json }},
        "supply_temp": {{ states('sensor.heatpump_hp1_temperature_water_out') | float(none) | to_json }},
        "return_temp": {{ states('sensor.heatpump_hp1_temperature_water_in') | float(none) | to_json }},
        "power_in_kw": {{ states('sensor.heatpump_power_input_kw') | float(none) | to_json }},
        "api_key": "hdp_your_api_key_here"
      }
```

### Template filters explained

The template `{{ states('sensor.x') | float(none) | to_json }}` works as follows:

The template `{{ states('sensor.x') | float(none) | to_json }}` works as follows:

| Filter | Purpose |
|--------|---------|
| `states('sensor.x')` | Reads the current sensor value |
| `float(none)` | Converts to a number, or `none` if the sensor is unavailable/unknown |
| `to_json` | Outputs the number, or the JSON literal `null` when the value is `none` |

For on/off sensors (`binary_sensor.*`) use:

```jinja
{{ {'on': true, 'off': false}.get(states('binary_sensor.x')) | to_json }}
```

This outputs `true`, `false` or `null`.

These templates make sure an unavailable sensor sends `null` instead of producing invalid JSON, which would make the whole request fail.

### Brand examples

Complete, ready-to-adapt configurations for specific heat pumps are in [`examples/`](examples/):

| Brand / model | Read out with | File |
|---|---|---|
| Itho Daalderop HP-S 55 (air/water) | [Heatpump Reader and Controller](https://github.com/electropaultje/template-itho-daalderop-module) (ESPHome) | [`examples/itho_daalderop_hp_s55.yaml`](examples/itho_daalderop_hp_s55.yaml) |

---

## Step 3: Add the Automation to automations.yaml

1. Open your `automations.yaml` file
2. Copy the contents of `automation.yaml` from this folder and paste it in
3. Save the file

Alternatively, you can create this automation via the Home Assistant UI:

1. Go to **Settings** → **Automations & Scenes** → **Create Automation**
2. **Trigger**: Time pattern — set minutes to `/5` and hours to `*`
3. **Action**: Call service → `rest_command.send_data_to_gbs`
4. Save the automation

---

## Step 4: Reload and Test

1. Go to **Developer Tools** → **YAML** → click **REST commands** to reload the REST command
2. Also click **Automations** to reload the automation
3. To test immediately: go to **Developer Tools** → **Services**
4. Search for `rest_command.send_data_to_gbs` and click **Call Service**
5. Check the GBS Dashboard to verify the data appears

If something goes wrong, check **Settings** → **System** → **Logs** for error messages.

---

## Field Reference

| Payload field | What it represents | Example entity ID |
|---|---|---|
| `indoor_temp` | Room temperature from thermostat | `sensor.heatpump_thermostat_room_temperature` |
| `indoor_setpoint` | Target room temperature | `sensor.heatpump_thermostat_room_setpoint` |
| `outdoor_temp` | Outside air temperature | `sensor.heatpump_hp1_temperature_outside` |
| `supply_temp` | Water temperature leaving the heat pump | `sensor.heatpump_hp1_temperature_water_out` |
| `supply_setpoint` | Target supply water temperature | `sensor.heatpump_hp1_supply_setpoint` |
| `return_temp` | Water temperature returning to heat pump | `sensor.heatpump_hp1_temperature_water_in` |
| `flow_rate_lmin` | Water flow rate in L/min | `sensor.heatpump_flowrate_lmin` |
| `power_in_kw` | Electrical power consumed (kW) | `sensor.heatpump_power_input_kw` |
| `heat_out_kw` | Thermal power output (kW) | `sensor.heatpump_power_output_kw` |
| `hot_water_temp` | Domestic hot water tank temperature | `sensor.heatpump_dhw_temperature` |
| `hot_water_setpoint` | Target hot water temperature | `sensor.heatpump_dhw_setpoint` |
| `hot_water_flag` | True when heat pump is in DHW mode | `binary_sensor.heatpump_dhw_mode` |
| `cooling_flag` | True when heat pump is in cooling mode | `binary_sensor.heatpump_cooling_mode` |
| `brine_in_temp` | Brine/ground loop inlet temperature | `sensor.heatpump_brine_in_temperature` |
| `brine_out_temp` | Brine/ground loop outlet temperature | `sensor.heatpump_brine_out_temperature` |
| `brine_flow_rate` | Brine circuit flow rate (L/min) | `sensor.heatpump_brine_flow_rate` |
| `compressor_freq` | Compressor frequency (Hz) | `sensor.heatpump_compressor_frequency` |
| `hot_gas_temp` | Refrigerant hot gas (compressor discharge) temperature | `sensor.heatpump_discharge_temperature` |
| `liquid_line_temp` | Refrigerant liquid line temperature | `sensor.heatpump_liquid_line_temperature` |
| `suction_gas_temp` | Refrigerant suction gas temperature | `sensor.heatpump_suction_gas_temperature` |
| `condensor_out_temp` | Refrigerant condenser outlet temperature | `sensor.heatpump_condensor_out_temperature` |
| `total_energy_in_heating_kwh` | Cumulative electrical energy input for heating | `sensor.heatpump_total_energy_in_heating` |
| `total_energy_in_dhw_kwh` | Cumulative electrical energy input for DHW | `sensor.heatpump_total_energy_in_dhw` |
| `total_energy_out_heating_kwh` | Cumulative thermal energy output for heating | `sensor.heatpump_total_energy_out_heating` |
| `total_energy_out_dhw_kwh` | Cumulative thermal energy output for DHW | `sensor.heatpump_total_energy_out_dhw` |

`power_in_kW` and `heat_out_kW` (capital W) are older names for `power_in_kw` and `heat_out_kw`. The backend still accepts them, but new configurations should use the lowercase names.

Any field set to `null` (sensor unavailable or not configured) is ignored by the backend — the backend will compute what it can from the available data. The entity IDs above are examples; use Developer Tools → States to find the exact IDs for your specific heat pump integration.
