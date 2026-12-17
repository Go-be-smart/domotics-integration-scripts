# Itho Daalderop HP-S 55 → go be smart (Home Assistant)

Step-by-step guide for sending data from an Itho Daalderop HP-S 55 air/water heat pump to the go be smart dashboard, using the package [`itho_daalderop_hp_s55.yaml`](itho_daalderop_hp_s55.yaml).

## Prerequisites

- The heat pump is read out with the ESPHome **Heatpump Reader and Controller** module by electropaultje ([template-itho-daalderop-module](https://github.com/electropaultje/template-itho-daalderop-module) / [heatpump-listener-ithodaalderop](https://github.com/electropaultje/heatpump-listener-ithodaalderop)), and its sensors are visible in Home Assistant
- A go be smart device API key (`hdp_...`)

> The [itho_amber](https://github.com/remmob/itho_amber) integration is for the Itho Amber, not the HP-S, and uses different sensor names. This example does not work with it as-is. For an Itho Daalderop WPU (ground/water source), see [`itho_daalderop_wpu_5g.md`](itho_daalderop_wpu_5g.md).

---

## Step 1: Find the entity ID prefix

All entities of the module share a prefix, for example `sensor.heatpump_controller_itho_daalderop_ambient_temperature`. If the device is assigned to an area, Home Assistant may put the area name in front of it, e.g. `sensor.attic_heatpump_controller_itho_daalderop_ambient_temperature`.

Go to **Developer Tools** → **Template** and paste:

```jinja
{%- for e in integration_entities('esphome') | sort %}
{{ e }} = {{ states(e) }}   ({{ state_attr(e, 'friendly_name') }})
{%- endfor %}
```

Look for the line ending in `_ambient_temperature`. Everything between `sensor.` and `ambient_temperature` is your prefix, e.g. `attic_heatpump_controller_itho_daalderop_`.

---

## Step 2: Store the API key

Add to `/config/secrets.yaml`:

```yaml
gbs_api_key: hdp_your_api_key_here
```

---

## Step 3: Enable packages

Add to `/config/configuration.yaml` (if a `homeassistant:` block already exists, add only the `packages:` line inside it):

```yaml
homeassistant:
  packages: !include_dir_named packages
```

---

## Step 4: Add the package

1. Save [`itho_daalderop_hp_s55.yaml`](itho_daalderop_hp_s55.yaml) as `/config/packages/gobesmart.yaml`
2. Directly below `payload: >`, set your prefix from Step 1:
   ```yaml
       payload: >
         {% set p = 'attic_heatpump_controller_itho_daalderop_' %}
   ```
   Keep the leading spaces; YAML is indentation-sensitive.
3. Optionally, choose how flow is determined (`flow_source`, see [Flow and COP](#flow-and-cop))

---

## Step 5: Restart and check

1. **Developer Tools** → **YAML** → **Check configuration**
2. **Restart Home Assistant** fully. The first time, reloading YAML is not enough
3. Run the check template below
4. Open the automation **go be smart — post heat pump data** and click **Run actions**. The data should appear in the dashboard within a few minutes. After that it is sent every 5 minutes

---

## Check template

Paste this in **Developer Tools** → **Template**. Set `p` to your prefix. It calculates every field the same way the package does and checks whether the values are plausible.

```jinja
{%- set p = 'heatpump_controller_itho_daalderop_' %}
{%- set pump_flow_lmin = {'1000': 0, '500': 10, '250': 13, 'high': 16} %}
{%- set volts = states('sensor.' ~ p ~ 'supply_voltage') | float(none) %}
{%- set amps = states('sensor.' ~ p ~ 'running_current') | float(none) %}
{%- set pump_raw = states('sensor.' ~ p ~ 'internal_pump_speed_state') | int(none) %}
{%- set flow = pump_flow_lmin.get(pump_raw | string, pump_flow_lmin['high']) if pump_raw is not none else none %}
{%- set valve = states('binary_sensor.' ~ p ~ 'three_way_valve_state') %}
{%- set d = {
  'outdoor_temp':       states('sensor.' ~ p ~ 'ambient_temperature') | float(none),
  'supply_temp':        states('sensor.' ~ p ~ 'heat_exchanger_water_outlet_temperature') | float(none),
  'return_temp':        states('sensor.' ~ p ~ 'heat_exchanger_water_inlet_temperature') | float(none),
  'hot_water_temp':     states('sensor.' ~ p ~ 'domestic_hot_water_temperature') | float(none),
  'flow_rate_lmin':     flow,
  'compressor_freq':    states('sensor.' ~ p ~ 'compressor_working_speed') | float(none),
  'hot_gas_temp':       states('sensor.' ~ p ~ 'discharge_temperature') | float(none),
  'suction_gas_temp':   states('sensor.' ~ p ~ 'suction_temperature') | float(none),
  'condensor_out_temp': states('sensor.' ~ p ~ 'indoor_coil_temperature') | float(none),
  'power_in_kw':        (volts * amps / 1000) | round(3) if volts is not none and amps is not none else none,
} %}
{%- set ranges = {
  'outdoor_temp': [-30, 45, '°C'], 'supply_temp': [5, 75, '°C'], 'return_temp': [5, 75, '°C'],
  'hot_water_temp': [5, 80, '°C'], 'flow_rate_lmin': [0, 40, 'l/min'], 'compressor_freq': [0, 140, 'Hz'],
  'hot_gas_temp': [-10, 130, '°C'], 'suction_gas_temp': [-40, 40, '°C'], 'condensor_out_temp': [-10, 80, '°C'],
  'power_in_kw': [0, 6, 'kW'],
} %}
FIELDS
{%- for k, v in d.items() %}
{%- set r = ranges[k] %}
{{ '❌ empty (null)' if v is none else ('✅' if r[0] <= v <= r[1] else '⚠️ outside ' ~ r[0] ~ '…' ~ r[1]) }}  {{ k }} = {{ v }} {{ r[2] if v is not none }}
{%- endfor %}
{{ '✅' if valve in ['on', 'off'] else '❌ empty (null)' }}  hot_water_flag = {{ {'on': false, 'off': true}.get(valve) }}  (three-way valve: {{ 'heating' if valve == 'on' else 'hot water' if valve == 'off' else valve }})

CHECKS
{%- set running = (d.compressor_freq or 0) > 0 %}
Compressor: {{ 'running (' ~ d.compressor_freq ~ ' Hz)' if running else 'off, the checks below only make sense while it runs' }}
{%- if running %}
{{ '✅' if d.power_in_kw and d.power_in_kw > 0.2 else '⚠️' }}  power > 0.2 kW ({{ d.power_in_kw }} kW)
{{ '✅' if d.flow_rate_lmin and d.flow_rate_lmin > 0 else '⚠️' }}  pump running, flow > 0 ({{ d.flow_rate_lmin }} l/min, pump state {{ pump_raw }})
{{ '✅' if d.supply_temp is not none and d.return_temp is not none and d.supply_temp > d.return_temp else '⚠️' }}  supply warmer than return ({{ d.supply_temp }} > {{ d.return_temp }})
{{ '✅' if d.hot_gas_temp is not none and d.suction_gas_temp is not none and d.hot_gas_temp > d.suction_gas_temp + 10 else '⚠️' }}  hot gas well above suction gas ({{ d.hot_gas_temp }} > {{ d.suction_gas_temp }})
{%- if d.flow_rate_lmin and d.supply_temp is not none and d.return_temp is not none %}
{%- set heat = (d.flow_rate_lmin / 60 * 4.19 * (d.supply_temp - d.return_temp)) | round(2) %}
ℹ️  estimated heat output {{ heat }} kW{{ ', COP ≈ ' ~ (heat / d.power_in_kw) | round(1) if d.power_in_kw }}{{ '  ⚠️ COP implausible, check flow/power' if d.power_in_kw and not (1.5 <= heat / d.power_in_kw <= 7) }}
{%- endif %}
{%- endif %}
```

- **FIELDS**: ✅ means within a normal range, ⚠️ means an odd value (wrong unit?), ❌ means the field is sent as `null`
- **CHECKS**: only shown while the compressor runs. Run the template again when the heat pump is active to see whether the flow and power estimates give a plausible COP

If you changed `flow_source` or `pump_flow_lmin` in the package, make the same change at the top of this template.

### Are the values being updated?

The module only receives values when there is traffic on the heat pump's Modbus. If the values stay exactly the same for hours, check when they last changed:

```jinja
{%- set p = 'heatpump_controller_itho_daalderop_' %}
{%- for e in ['ambient_temperature', 'heat_exchanger_water_outlet_temperature', 'discharge_temperature', 'compressor_working_speed'] %}
{{ e }}: {{ states('sensor.' ~ p ~ e) }}, last changed {{ relative_time(states['sensor.' ~ p ~ e].last_changed) }} ago
{%- endfor %}
```

If the outdoor temperature hasn't changed for hours, the values are probably frozen while the heat pump is idle, and the dashboard receives the same stale values every 5 minutes.

---

## Mapping

| Module sensor | API field | Note |
|---|---|---|
| Ambient temperature | `outdoor_temp` | |
| Heat exchanger water outlet temperature | `supply_temp` | |
| Heat exchanger water inlet temperature | `return_temp` | |
| Domestic hot water temperature | `hot_water_temp` | |
| Three way valve state | `hot_water_flag` | on = heating, off = hot water |
| Internal pump speed state | `flow_rate_lmin` | estimate, see below |
| Compressor working speed | `compressor_freq` | |
| Discharge temperature | `hot_gas_temp` | |
| Suction temperature | `suction_gas_temp` | |
| Indoor coil temperature | `condensor_out_temp` | refrigerant side of the plate heat exchanger |
| Supply voltage × Running current | `power_in_kw` | estimate, see below |

Not sent: Inside temperature (0.0 °C without a room sensor), Heating cooling temperature (a measured water temperature, not a setpoint), pressures, fan speed, expansion valve, outdoor coil temperature, defrost and auxiliary heater (no API field), and energy counters (not available from the module).

---

## Flow and COP

The heat pump does not measure water flow, but the backend needs flow to calculate heat output and COP. Set `flow_source` in the package:

| `flow_source` | How | Accuracy |
|---|---|---|
| `'pump_speed'` (default) | Estimate per pump step: off = 0, low = 10, medium = 13, high = 16 l/min | Rough. "High" is the rated 5.5 kW at a 5 K temperature difference; low and medium are scaled down. Real flow depends on radiators, valves and the three-way valve position |
| `'pulse_meter'` | Pulse flow meter on the module's flow input; set **Flow sensor calibration** (pulses per litre). Appears as `Pulse meter` | Accurate |
| `'none'` | No flow sent | No heat output or COP in the dashboard |

To improve the estimate without a pulse meter, measure the flow once per pump step (e.g. with a clamp-on ultrasonic flow meter) and fill in `pump_flow_lmin`.

The electrical power is also an estimate: outdoor unit voltage × current, without power factor and without the indoor unit and circulation pump. If you have a kWh meter on the heat pump group, use that sensor for `power_in_kw` instead.

---

## Troubleshooting

| Problem | Cause and fix |
|---|---|
| All check template lines show ❌ | Wrong prefix. Repeat Step 1 and update `p`, in both the package and the template |
| `Action rest_command.send_data_to_gbs does not exist` | Package not loaded. Restart fully, check the location `/config/packages/gobesmart.yaml`, run **Check configuration** |
| `Integration 'rest_command' has duplicate key` | An old `rest_command:` block with the same name is still in `configuration.yaml` |
| `unknown scalar tag !secret` | The automation was pasted into the UI editor. Keep it in the package file |
| `No device found with the provided API key` (404) | Wrong key in `secrets.yaml`. Keys start with `hdp_` |
| `hot_water_flag` is always `true` | Expected while the heat pump is idle: the three-way valve is then in the hot water position |
| Values never change | See [Are the values being updated?](#are-the-values-being-updated) |

See also the general [Home Assistant guide](../README.md).
