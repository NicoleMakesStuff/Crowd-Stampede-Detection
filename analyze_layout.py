
import numpy as np
from PIL import Image

def analyze_floor_plan(image_path, grid_size=40):
    try:
        # Load image
        img = Image.open(image_path).convert('L') # Grayscale
        
        # Resize to grid size (NEAREST to preserve sharp lines and avoid blur)
        img_small = img.resize((grid_size, grid_size), Image.Resampling.NEAREST)
        
        # Convert to numpy array
        data = np.array(img_small)
        
        print(f"TS Generation from {image_path} ({grid_size}x{grid_size})")
        
        print("const layoutString = [")
        
        threshold = 230
        
        for y in range(grid_size):
            row_str = "  \""
            for x in range(grid_size):
                val = data[y, x]
                if val < threshold:
                    row_str += "#" # Wall
                else:
                    row_str += "." # Empty
            row_str += "\","
            print(row_str)
        print("]")
            
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    analyze_floor_plan("public/floor-plan-background.png", 40)
