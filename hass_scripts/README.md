# Sending Heat Pump Data from Home Assistant to go be smart

This guide walks you through setting up automatic data posting from your Home Assistant heat pump sensors to the go be smart dashboard. Everything lives in one Home Assistant *package* file, and your API key is kept in `secrets.yaml`.

## Prerequisites

- A running Home Assistant instance with heat pump sensors already integrated
- A go be smart account with a device API key (`hdp_...`)

---

## Step 1: Find Your Sensor Entity IDs

Before setting up the integration, you need to find the exact entity IDs that Home Assistant uses for your heat pump sensors.

1. In Home Assistant, go to **Developer Tools** → **States**
2. Use the filter box to search for your heat pump sensors (try `heatpump`, `heat_pump`, or your integration name)
3. Note down the **Entity ID** for each sensor value you need (e.g. `sensor.heatpump_hp1_temperature_outside`)

You can also browse **Settings** → **Devices & Services** → click your heat pump integration → **Entities** to see all available sensors.

---

## Step 2: Store Your API Key in secrets.yaml

Open `/config/secrets.yaml` (create it if it doesn't exist) and add your device API key:

```yaml
gbs_api_key: hdp_your_api_key_here
```

The key is only stored here. The package passes it to the REST command, so it never appears in your configuration files or in screenshots of them.

---

## Step 3: Enable Packages

A package is a YAML file that groups the REST command and the automation in one place. In `/config/configuration.yaml`, add:

```yaml
homeassistant:
  packages: !include_dir_named packages
```

If your `configuration.yaml` already has a `homeassistant:` block, add only the `packages:` line inside that block. A second `homeassistant:` key would silently override the first one.

---

## Step 4: Add the go be smart Package

1. Create the folder `/config/packages/` (next to `configuration.yaml`)
2. Copy [`packages/gobesmart.yaml`](packages/gobesmart.yaml) from this repo to `/config/packages/gobesmart.yaml`, or start from one of the [brand examples](#brand-examples)
3. Replace the `sensor.YOUR_*` entity IDs with the ones you found in Step 1
4. **Remove any lines for sensors you don't have.** The backend ignores `null` values and computes what it can from the available data

Don't put the API key in this file. It comes from `secrets.yaml` via the automation at the bottom of the package.

### Minimal example

If you only have basic sensors (indoor temp, outdoor temp, supply/return temps and power), your package might look like this:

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
        "api_key": "{{ api_key }}"
      }

automation:
  - id: gbs_post_heat_pump_data
    alias: "go be smart — post heat pump data"
    triggers:
      - trigger: time_pattern
        minutes: "/5"
    actions:
      - action: rest_command.send_data_to_gbs
        data:
          api_key: !secret gbs_api_key
    mode: single
```

### Template filters explained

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

These templates make sure an unavailable sensor sends `null` instead of producing invalid JSON, which would make the whole request fail. Don't put quotes around them: `"{{ states('sensor.x') }}"` sends the text `"unavailable"` when a sensor drops out, and the backend then rejects the whole request.

### Brand examples

Complete, ready-to-adapt packages for specific heat pumps are in [`examples/`](examples/):

| Brand / model | Read out with | Package | Guide |
|---|---|---|---|
| Itho Daalderop HP-S 55 (air/water) | [Heatpump Reader and Controller](https://github.com/electropaultje/template-itho-daalderop-module) (ESPHome) | [`itho_daalderop_hp_s55.yaml`](examples/itho_daalderop_hp_s55.yaml) | [`itho_daalderop_hp_s55.md`](examples/itho_daalderop_hp_s55.md) |
| Itho Daalderop WPU 4G/5G, e.g. WPU 65i-5G (ground/water source) | [NRG Watch non-CVE wifi module](https://www.nrgwatch.nl/products/itho-non-cve-wifi-module) (MQTT) | [`itho_daalderop_wpu_5g.yaml`](examples/itho_daalderop_wpu_5g.yaml) | [`itho_daalderop_wpu_5g.md`](examples/itho_daalderop_wpu_5g.md) |
| NIBE SMO 40 + AMS 20 (air/water) | ESP with [nibegw](https://github.com/elupus/esphome-nibe) + Nibe Heat Pump integration, or your own software | [`nibe_smo40_ams20.yaml`](examples/nibe_smo40_ams20.yaml) | [`nibe_smo40_ams20.md`](examples/nibe_smo40_ams20.md) |

---

## Step 5: Restart and Test

1. Go to **Developer Tools** → **YAML** → **Check configuration**, and fix any errors it reports
2. **Restart Home Assistant** (**Settings** → ⋮ → **Restart Home Assistant**). The first time you enable packages a full restart is required; reloading YAML is not enough. After later changes to the package, reloading **REST commands** and **Automations** under **Developer Tools** → **YAML** is enough
3. To test immediately: go to **Developer Tools** → **Actions**, choose `rest_command.send_data_to_gbs`, switch to YAML mode and run:
   ```yaml
   action: rest_command.send_data_to_gbs
   data:
     api_key: hdp_your_api_key_here
   ```
   (The UI editor does not support `!secret`, so for this one-off test type the key in directly. It is not saved.)
   Or open the automation **go be smart — post heat pump data** under **Settings** → **Automations & Scenes** and click **Run actions**
4. Check the go be smart dashboard to verify the data appears

### Troubleshooting

| Problem | Cause and fix |
|---|---|
| `Action rest_command.send_data_to_gbs does not exist` | The package was not loaded. Restart Home Assistant fully, check that the file is at `/config/packages/gobesmart.yaml`, and run **Check configuration** |
| `Integration 'rest_command' has duplicate key` | You still have an old `rest_command:` block with the same name in `configuration.yaml`. Remove it |
| `Secret gbs_api_key not defined` | The name in `secrets.yaml` doesn't match. It must be exactly `gbs_api_key` |
| `unknown scalar tag !secret` | You pasted the automation into the UI editor. Keep the automation in the package file; the UI can't handle `!secret` |
| `No device found with the provided API key` (404) | The API key in `secrets.yaml` is wrong. Keys start with `hdp_` |

The automation from the package shows up in the UI as read-only. That is expected: edit it in the package file.

For other errors, check **Settings** → **System** → **Logs**.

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
