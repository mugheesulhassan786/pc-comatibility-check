const express = require('express');
const cors = require('cors');
const path = require('path');
const axios = require('axios');
const { loadAllComponents } = require('./src/dataLoader');

const app = express();
const PORT = process.env.PORT || 3000;

// Load all component data at startup
console.log('Loading component data...');
const allComponents = loadAllComponents();
console.log('Component data loaded successfully!');

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Serve the main page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// API endpoint to get component data
app.get('/api/components/:type', async (req, res) => {
  try {
    const type = req.params.type;
    
    // Get pagination parameters
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 100;
    
    // Map frontend type names to backend data keys
    const typeMapping = {
      'cpu': 'cpu',
      'motherboard': 'motherboard',
      'gpu': 'gpu',
      'ram': 'ram',
      'case': 'case',
      'psu': 'psu'
    };
    
    const backendType = typeMapping[type];
    
    if (backendType && allComponents[backendType]) {
      // Add IDs to components if they don't have them
      const componentsWithIds = allComponents[backendType].map((component, index) => ({
        ...component,
        id: component.id || index + 1
      }));
      
      // Implement pagination
      const startIndex = (page - 1) * limit;
      const endIndex = page * limit;
      const paginatedComponents = componentsWithIds.slice(startIndex, endIndex);
      
      // Return paginated results with metadata
      res.json({
        components: paginatedComponents,
        pagination: {
          currentPage: page,
          totalPages: Math.ceil(componentsWithIds.length / limit),
          totalComponents: componentsWithIds.length,
          hasNextPage: endIndex < componentsWithIds.length,
          hasPrevPage: startIndex > 0
        }
      });
    } else {
      res.status(404).json({ error: 'Component type not found' });
    }
  } catch (error) {
    console.error('Error fetching components:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// API endpoint to get compatible components based on selected components
app.post('/api/compatible-components', (req, res) => {
  try {
    const selectedComponents = req.body;
    
    // Filter components based on compatibility rules
    const compatibleComponents = {};
    
    // Get selected CPU socket if available
    const selectedCpuSocket = selectedComponents.cpu ? selectedComponents.cpu.socket : null;
    
    // Filter motherboards based on CPU socket
    if (selectedCpuSocket) {
      compatibleComponents.motherboard = allComponents.motherboard.filter(mb => mb.socket === selectedCpuSocket);
    } else {
      compatibleComponents.motherboard = allComponents.motherboard;
    }
    
    // Get selected motherboard socket/form factor if available
    const selectedMbSocket = selectedComponents.motherboard ? selectedComponents.motherboard.socket : null;
    const selectedMbFormFactor = selectedComponents.motherboard ? selectedComponents.motherboard.formFactor : null;
    
    // Filter CPUs based on motherboard socket
    if (selectedMbSocket) {
      compatibleComponents.cpu = allComponents.cpu.filter(cpu => cpu.socket === selectedMbSocket);
    } else if (selectedCpuSocket) {
      // If CPU is selected but motherboard isn't, show all CPUs with the same socket
      compatibleComponents.cpu = allComponents.cpu.filter(cpu => cpu.socket === selectedCpuSocket);
    } else {
      compatibleComponents.cpu = allComponents.cpu;
    }
    
    // Filter cases based on motherboard form factor
    if (selectedMbFormFactor) {
      compatibleComponents.case = allComponents.case.filter(c => c.form_factor === selectedMbFormFactor);
    } else {
      compatibleComponents.case = allComponents.case;
    }
    
    // Get selected GPU length if available
    const selectedGpuLength = selectedComponents.gpu ? selectedComponents.gpu.length : null;
    
    // Filter cases based on GPU length
    if (selectedGpuLength) {
      compatibleComponents.case = (compatibleComponents.case || allComponents.case).filter(c => c.length >= selectedGpuLength);
    }
    
    // For components without specific filtering rules, show all options
    compatibleComponents.gpu = allComponents.gpu;
    compatibleComponents.ram = allComponents.ram;
    compatibleComponents.psu = allComponents.psu;
    
    res.json(compatibleComponents);
  } catch (error) {
    console.error('Error fetching compatible components:', error);
    res.status(500).json({ error: 'Failed to fetch compatible components' });
  }
});

// API endpoint to check compatibility
app.post('/api/compatibility', (req, res) => {
  try {
    const { cpu, motherboard, gpu, ram, case: pcCase, psu } = req.body;
    
    const issues = [];
    
    // Check CPU and motherboard socket compatibility
    if (cpu && motherboard && cpu.socket !== motherboard.socket) {
      issues.push(`CPU socket (${cpu.socket}) is not compatible with motherboard socket (${motherboard.socket})`);
    }
    
    // Check motherboard and case form factor compatibility
    if (motherboard && pcCase && motherboard.form_factor !== pcCase.form_factor) {
      issues.push(`Motherboard form factor (${motherboard.form_factor}) may not fit in case (${pcCase.form_factor})`);
    }
    
    // Check GPU and case size compatibility
    if (gpu && pcCase && gpu.length > pcCase.length) {
      issues.push(`GPU length (${gpu.length}mm) exceeds case max length (${pcCase.length}mm)`);
    }
    
    // Check RAM compatibility with motherboard
    if (ram && motherboard) {
      // Check if RAM speed is supported by motherboard
      if (motherboard.memory_speed && ram.speed) {
        const maxRamSpeed = Math.max(...motherboard.memory_speed);
        const ramSpeed = Array.isArray(ram.speed) ? ram.speed[1] : ram.speed;
        if (ramSpeed > maxRamSpeed) {
          issues.push(`RAM speed (${ramSpeed}MHz) exceeds motherboard maximum supported speed (${maxRamSpeed}MHz)`);
        }
      }
    }
    
    // Check PSU wattage (simplified check)
    if (cpu && psu) {
      // Estimate system power consumption
      let estimatedWattage = 0;
      
      // CPU power estimation
      if (cpu.tdp) {
        estimatedWattage += cpu.tdp;
      } else {
        // Fallback estimation based on CPU name
        estimatedWattage += cpu.name.includes('i9') || cpu.name.includes('Ryzen 9') ? 125 : 65;
      }
      
      // GPU power estimation
      if (gpu && gpu.tdp) {
        estimatedWattage += gpu.tdp;
      } else if (gpu) {
        // Fallback estimation based on GPU name
        estimatedWattage += gpu.name.includes('RTX 4090') ? 450 : 
                          gpu.name.includes('RTX 4080') ? 320 : 
                          gpu.name.includes('RX 7900') ? 300 : 150;
      }
      
      // Add some headroom
      estimatedWattage = Math.round(estimatedWattage * 1.2);
      
      if (psu.wattage < estimatedWattage) {
        issues.push(`PSU wattage (${psu.wattage}W) may be insufficient for estimated system power (${estimatedWattage}W)`);
      }
    }
    
    if (issues.length === 0) {
      res.json({ 
        compatible: true, 
        message: 'All selected components are compatible!',
        issues: []
      });
    } else {
      res.json({ 
        compatible: false, 
        message: 'Compatibility issues detected:',
        issues: issues
      });
    }
  } catch (error) {
    console.error('Error checking compatibility:', error);
    res.status(500).json({ error: 'Failed to check compatibility' });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
