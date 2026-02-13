import streamlit as st
import numpy as np
import matplotlib.pyplot as plt
import time
import random

GRID_SIZE = 10

st.set_page_config(layout="wide")

if "grid" not in st.session_state:
    st.session_state.grid = np.zeros((GRID_SIZE, GRID_SIZE))

if "total_energy" not in st.session_state:
    st.session_state.total_energy = 0
def generate_dummy_pressure(mode="normal"):
    if mode == "normal":
        return random.randint(500, 1200)
    elif mode == "running":
        return random.randint(1500, 2500)
    elif mode == "stampede":
        return random.randint(3000, 4095)

def update_virtual_grid(pressure):
    grid = st.session_state.grid

    # Fade previous values (simulate movement decay)
    grid *= 0.95

    # Random position of activity
    x = random.randint(0, GRID_SIZE - 1)
    y = random.randint(0, GRID_SIZE - 1)

    normalized_pressure = pressure / 4095

    # Apply to center tile
    grid[x, y] += normalized_pressure

    # Spread to neighbors
    for dx in [-1, 0, 1]:
        for dy in [-1, 0, 1]:
            nx, ny = x + dx, y + dy
            if 0 <= nx < GRID_SIZE and 0 <= ny < GRID_SIZE:
                noise = random.uniform(0.6, 0.9)
                grid[nx, ny] += normalized_pressure * noise

    grid[:] = np.clip(grid, 0, 1)

def calculate_risk():
    grid = st.session_state.grid
    
    avg_pressure = np.mean(grid)
    active_tiles = np.sum(grid > 0.5)

    # Initialize counter if not exists
    if "risk_counter" not in st.session_state:
        st.session_state.risk_counter = 0

    # Sustained pressure logic
    if avg_pressure > 0.3:
        st.session_state.risk_counter += 1
    else:
        st.session_state.risk_counter = 0

    # Risk classification
    if st.session_state.risk_counter > 5 and active_tiles > 15:
        return "HIGH RISK"
    elif avg_pressure > 0.2:
        return "MEDIUM RISK"
    else:
        return "SAFE"


def draw_heatmap():
    grid = st.session_state.grid
    fig, ax = plt.subplots()
    heatmap = ax.imshow(grid, cmap="RdYlGn_r", vmin=0, vmax=1)
    plt.colorbar(heatmap)
    ax.set_title("Virtual Crowd Pressure Map")
    return fig
st.title("🚨 Smart Crowd Monitoring System")

mode = st.selectbox("Simulation Mode", ["normal", "running", "stampede"])

if st.button("Simulate Step"):
    pressure = generate_dummy_pressure(mode)
    update_virtual_grid(pressure)
    st.session_state.total_energy += pressure * 0.00001

risk = calculate_risk()

col1, col2 = st.columns(2)

with col1:
    fig = draw_heatmap()
    st.pyplot(fig)

with col2:
    st.metric("Energy Generated (mW)", round(st.session_state.total_energy, 2))

    if risk == "HIGH RISK":
        st.error("🚨 STAMPEDE DETECTED")
    elif risk == "MEDIUM RISK":
        st.warning("⚠ Crowd Building")
    else:
        st.success("SAFE")
