import cv2
import json
import numpy as np

# Load the image
img = cv2.imread('floorplan.png', 0) # Read as grayscale

# 1. Threshold: Turn walls/empty space black (0), walkable space white (255)
# Note: You might need to invert this depending on your screenshot. 
# We want: 0 = Invalid, 1 = Valid.
_, thresh = cv2.threshold(img, 200, 1, cv2.THRESH_BINARY) 

# 2. Resize to match your dashboard grid exactly (40x40)
# INTER_AREA is crucial to preserve wall details when shrinking
small_grid = cv2.resize(thresh, (40, 40), interpolation=cv2.INTER_AREA)

# 3. Save as JSON
with open('building_mask.json', 'w') as f:
    json.dump(small_grid.tolist(), f)

print("✅ building_mask.json created!")