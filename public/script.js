console.log('Script loaded');

// Wait for DOM to be fully loaded
console.log('Current document ready state:', document.readyState);
if (document.readyState === 'loading') {
  console.log('DOM not fully loaded, waiting for DOMContentLoaded event');
  document.addEventListener('DOMContentLoaded', function() {
    console.log('DOMContentLoaded event fired');
    initializeApp();
  });
} else {
  console.log('DOM already loaded, initializing app');
  initializeApp();
}

// Initialize the application
async function initializeApp() {
  console.log('Initializing app');
  
  // DOM Elements
  const cpuSelect = document.getElementById('cpu');
  const motherboardSelect = document.getElementById('motherboard');
  const gpuSelect = document.getElementById('gpu');
  const ramSelect = document.getElementById('ram');
  const caseSelect = document.getElementById('case');
  const psuSelect = document.getElementById('psu');
  const checkCompatibilityBtn = document.getElementById('checkCompatibility');
  const resultsDiv = document.getElementById('results');
  const compatibleComponentsDiv = document.getElementById('compatibleComponents');
  
  console.log('DOM Elements:', { cpuSelect, motherboardSelect, gpuSelect, ramSelect, caseSelect, psuSelect });

  // Store all components
  let allComponents = {
    cpu: [],
    motherboard: [],
    gpu: [],
    ram: [],
    case: [],
    psu: []
  };

  // Store selected components
  let selectedComponents = {
    cpu: null,
    motherboard: null,
    gpu: null,
    ram: null,
    case: null,
    psu: null
  };

  // Cache for compatible components to improve performance
  let compatibleComponentsCache = {};

  // Debounce function to limit API calls
  function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  }

  // Fetch components for each dropdown with pagination
  async function fetchComponents(type, page = 1, limit = 100) {
    try {
      console.log(`Fetching ${type} components, page: ${page}, limit: ${limit}`);
      showLoading(type);
      const response = await fetch(`/api/components/${type}?page=${page}&limit=${limit}`);
      if (!response.ok) {
        throw new Error(`Failed to fetch ${type} components`);
      }
      const data = await response.json();
      console.log(`Received ${type} components:`, data);
      hideLoading(type);
      return data;
    } catch (error) {
      console.error(`Error fetching ${type} components:`, error);
      hideLoading(type);
      return { components: [], pagination: {} };
    }
  }

  // Show loading indicator for a component type
  function showLoading(type) {
    const element = document.getElementById(`${type}-loading`);
    if (element) element.style.display = 'block';
  }

  // Hide loading indicator for a component type
  function hideLoading(type) {
    const element = document.getElementById(`${type}-loading`);
    if (element) element.style.display = 'none';
  }

  // Populate a dropdown with components
  function populateDropdown(selectElement, data, type) {
    console.log(`Populating ${type} dropdown with data:`, data);
    
    // Clear existing options except the first one
    selectElement.innerHTML = '<option value="">Select a component</option>';
    
    // Add components to dropdown
    const components = data.components || [];
    console.log(`Adding ${components.length} components to ${type} dropdown`);
    components.forEach(component => {
      const option = document.createElement('option');
      option.value = JSON.stringify(component);
      option.textContent = component.name;
      selectElement.appendChild(option);
    });
    
    // Show pagination info
    const pagination = data.pagination || {};
    if (pagination.totalComponents > components.length) {
      const option = document.createElement('option');
      option.disabled = true;
      option.textContent = `Showing ${components.length} of ${pagination.totalComponents} components`;
      selectElement.appendChild(option);
      
      // Add "Load more" option if there are more pages
      if (pagination.hasNextPage) {
        const loadMoreOption = document.createElement('option');
        loadMoreOption.disabled = true;
        loadMoreOption.textContent = `Load more (Page ${pagination.currentPage + 1} of ${pagination.totalPages})`;
        selectElement.appendChild(loadMoreOption);
      }
    }
    
    console.log(`Finished populating ${type} dropdown`);
  }

  // Populate a dropdown with filtered components
  function populateFilteredDropdown(selectElement, components, type, selectedComponent) {
    // Clear existing options except the first one
    selectElement.innerHTML = '<option value="">Select a component</option>';
    
    // Add components to dropdown (limit to 100 for performance with large datasets)
    const displayComponents = components.slice(0, 100);
    displayComponents.forEach(component => {
      const option = document.createElement('option');
      option.value = JSON.stringify(component);
      option.textContent = component.name;
      if (selectedComponent && component.id === selectedComponent.id) {
        option.selected = true;
      }
      selectElement.appendChild(option);
    });
    
    // Show count of total components
    if (components.length > 100) {
      const option = document.createElement('option');
      option.disabled = true;
      option.textContent = `... and ${components.length - 100} more components`;
      selectElement.appendChild(option);
    }
  }

  // Initialize dropdowns with all components
  async function initializeDropdowns() {
    console.log('Initializing dropdowns...');
    const [cpus, motherboards, gpus, rams, cases, psus] = await Promise.all([
      fetchComponents('cpu', 1, 100),
      fetchComponents('motherboard', 1, 100),
      fetchComponents('gpu', 1, 100),
      fetchComponents('ram', 1, 100),
      fetchComponents('case', 1, 100),
      fetchComponents('psu', 1, 100)
    ]);

    console.log('Received all components:', { cpus, motherboards, gpus, rams, cases, psus });

    // Store the full component lists (first 100 items) for filtering
    allComponents.cpu = cpus.components || [];
    allComponents.motherboard = motherboards.components || [];
    allComponents.gpu = gpus.components || [];
    allComponents.ram = rams.components || [];
    allComponents.case = cases.components || [];
    allComponents.psu = psus.components || [];

    console.log('Populating dropdowns...');
    // Populate dropdowns with paginated data
    populateDropdown(cpuSelect, cpus, 'cpu');
    populateDropdown(motherboardSelect, motherboards, 'motherboard');
    populateDropdown(gpuSelect, gpus, 'gpu');
    populateDropdown(ramSelect, rams, 'ram');
    populateDropdown(caseSelect, cases, 'case');
    populateDropdown(psuSelect, psus, 'psu');
    console.log('Finished populating dropdowns');
  }

  // Get compatible components based on current selections
  async function getCompatibleComponents() {
    try {
      // Create a cache key based on selected components
      const cacheKey = JSON.stringify(selectedComponents);
      
      // Check if we have cached results
      if (compatibleComponentsCache[cacheKey]) {
        return compatibleComponentsCache[cacheKey];
      }
      
      showLoading('compatibility');
      const response = await fetch('/api/compatible-components', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(selectedComponents),
      });
      
      if (!response.ok) {
        throw new Error('Failed to fetch compatible components');
      }
      
      const compatibleComponents = await response.json();
      hideLoading('compatibility');
      
      // Cache the results
      compatibleComponentsCache[cacheKey] = compatibleComponents;
      
      return compatibleComponents;
    } catch (error) {
      console.error('Error fetching compatible components:', error);
      hideLoading('compatibility');
      return {};
    }
  }

  // Update compatible components in dropdowns
  const updateCompatibleComponents = debounce(async () => {
    const compatibleComponents = await getCompatibleComponents();
    
    populateFilteredDropdown(cpuSelect, compatibleComponents.cpu || [], 'cpu', selectedComponents.cpu);
    populateFilteredDropdown(motherboardSelect, compatibleComponents.motherboard || [], 'motherboard', selectedComponents.motherboard);
    populateFilteredDropdown(gpuSelect, compatibleComponents.gpu || [], 'gpu', selectedComponents.gpu);
    populateFilteredDropdown(ramSelect, compatibleComponents.ram || [], 'ram', selectedComponents.ram);
    populateFilteredDropdown(caseSelect, compatibleComponents.case || [], 'case', selectedComponents.case);
    populateFilteredDropdown(psuSelect, compatibleComponents.psu || [], 'psu', selectedComponents.psu);
  }, 300);

  // Handle component selection changes
  function handleComponentChange(type, selectElement) {
    return function() {
      try {
        const selectedValue = selectElement.value;
        if (selectedValue) {
          selectedComponents[type] = JSON.parse(selectedValue);
        } else {
          selectedComponents[type] = null;
        }
        
        // Update compatible components in other dropdowns
        updateCompatibleComponents();
        
        // Clear compatible components display
        compatibleComponentsDiv.innerHTML = '';
      } catch (error) {
        console.error(`Error parsing ${type} selection:`, error);
        selectedComponents[type] = null;
      }
    };
  }

  // Check compatibility of selected components
  async function checkCompatibility() {
    try {
      showLoading('compatibility');
      
      const response = await fetch('/api/compatibility', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(selectedComponents),
      });
      
      if (!response.ok) {
        throw new Error('Failed to check compatibility');
      }
      
      const result = await response.json();
      hideLoading('compatibility');
      
      if (result.compatible) {
        resultsDiv.innerHTML = `<div class="success">✓ All components are compatible!</div>`;
      } else {
        resultsDiv.innerHTML = `
          <div class="error">
            <strong>⚠ Compatibility Issues:</strong>
            <ul>
              ${result.issues.map(issue => `<li>${issue}</li>`).join('')}
            </ul>
          </div>
        `;
      }
      
      // Show compatible components
      showCompatibleComponents();
    } catch (error) {
      console.error('Error checking compatibility:', error);
      hideLoading('compatibility');
      resultsDiv.innerHTML = `<div class="error">Error checking compatibility: ${error.message}</div>`;
    }
  }

  // Show compatible components in the dedicated section
  async function showCompatibleComponents() {
    try {
      const compatibleComponents = await getCompatibleComponents();
      
      let html = '<h3>Compatible Components</h3>';
      
      for (const [type, components] of Object.entries(compatibleComponents)) {
        if (components && components.length > 0) {
          html += `
            <div class="component-list">
              <h4>${type.charAt(0).toUpperCase() + type.slice(1)} (${components.length})</h4>
              <ul>
                ${components.slice(0, 10).map(component => `<li>${component.name}</li>`).join('')}
                ${components.length > 10 ? `<li>... and ${components.length - 10} more</li>` : ''}
              </ul>
            </div>
          `;
        }
      }
      
      compatibleComponentsDiv.innerHTML = html;
    } catch (error) {
      console.error('Error showing compatible components:', error);
      compatibleComponentsDiv.innerHTML = `<div class="error">Error loading compatible components: ${error.message}</div>`;
    }
  }

  // Event listeners
  cpuSelect.addEventListener('change', handleComponentChange('cpu', cpuSelect));
  motherboardSelect.addEventListener('change', handleComponentChange('motherboard', motherboardSelect));
  gpuSelect.addEventListener('change', handleComponentChange('gpu', gpuSelect));
  ramSelect.addEventListener('change', handleComponentChange('ram', ramSelect));
  caseSelect.addEventListener('change', handleComponentChange('case', caseSelect));
  psuSelect.addEventListener('change', handleComponentChange('psu', psuSelect));
  checkCompatibilityBtn.addEventListener('click', checkCompatibility);

  // Initialize dropdowns
  initializeDropdowns();
}

// Wait for DOM to be fully loaded
console.log('Current document ready state:', document.readyState);
if (document.readyState === 'loading') {
  console.log('DOM not fully loaded, waiting for DOMContentLoaded event');
  document.addEventListener('DOMContentLoaded', function() {
    console.log('DOMContentLoaded event fired');
    initializeApp();
  });
} else {
  console.log('DOM already loaded, initializing app');
  initializeApp();
}

// Show loading indicator for a component type
function showLoading(type) {
  const element = document.getElementById(`${type}-loading`);
  if (element) element.style.display = 'block';
}

// Hide loading indicator for a component type
function hideLoading(type) {
  const element = document.getElementById(`${type}-loading`);
  if (element) element.style.display = 'none';
}

// Populate a dropdown with components
function populateDropdown(selectElement, data, type) {
  console.log(`Populating ${type} dropdown with data:`, data);
  
  // Clear existing options except the first one
  selectElement.innerHTML = '<option value="">Select a component</option>';
  
  // Add components to dropdown
  const components = data.components || [];
  console.log(`Adding ${components.length} components to ${type} dropdown`);
  components.forEach(component => {
    const option = document.createElement('option');
    option.value = JSON.stringify(component);
    option.textContent = component.name;
    selectElement.appendChild(option);
  });
  
  // Show pagination info
  const pagination = data.pagination || {};
  if (pagination.totalComponents > components.length) {
    const option = document.createElement('option');
    option.disabled = true;
    option.textContent = `Showing ${components.length} of ${pagination.totalComponents} components`;
    selectElement.appendChild(option);
    
    // Add "Load more" option if there are more pages
    if (pagination.hasNextPage) {
      const loadMoreOption = document.createElement('option');
      loadMoreOption.disabled = true;
      loadMoreOption.textContent = `Load more (Page ${pagination.currentPage + 1} of ${pagination.totalPages})`;
      selectElement.appendChild(loadMoreOption);
    }
  }
  
  console.log(`Finished populating ${type} dropdown`);
}

// Populate a dropdown with filtered components
function populateFilteredDropdown(selectElement, components, type, selectedComponent) {
  // Clear existing options except the first one
  selectElement.innerHTML = '<option value="">Select a component</option>';
  
  // Add components to dropdown (limit to 100 for performance with large datasets)
  const displayComponents = components.slice(0, 100);
  displayComponents.forEach(component => {
    const option = document.createElement('option');
    option.value = JSON.stringify(component);
    option.textContent = component.name;
    if (selectedComponent && component.id === selectedComponent.id) {
      option.selected = true;
    }
    selectElement.appendChild(option);
  });
  
  // Show count of total components
  if (components.length > 500) {
    const option = document.createElement('option');
    option.disabled = true;
    option.textContent = `... and ${components.length - 500} more components`;
    selectElement.appendChild(option);
  }
}

// Initialize dropdowns with all components
async function initializeDropdowns() {
  console.log('Initializing dropdowns...');
  const [cpus, motherboards, gpus, rams, cases, psus] = await Promise.all([
    fetchComponents('cpu', 1, 100),
    fetchComponents('motherboard', 1, 100),
    fetchComponents('gpu', 1, 100),
    fetchComponents('ram', 1, 100),
    fetchComponents('case', 1, 100),
    fetchComponents('psu', 1, 100)
  ]);

  console.log('Received all components:', { cpus, motherboards, gpus, rams, cases, psus });

  // Store the full component lists (first 100 items) for filtering
  allComponents.cpu = cpus.components || [];
  allComponents.motherboard = motherboards.components || [];
  allComponents.gpu = gpus.components || [];
  allComponents.ram = rams.components || [];
  allComponents.case = cases.components || [];
  allComponents.psu = psus.components || [];

  console.log('Populating dropdowns...');
  // Populate dropdowns with paginated data
  populateDropdown(cpuSelect, cpus, 'cpu');
  populateDropdown(motherboardSelect, motherboards, 'motherboard');
  populateDropdown(gpuSelect, gpus, 'gpu');
  populateDropdown(ramSelect, rams, 'ram');
  populateDropdown(caseSelect, cases, 'case');
  populateDropdown(psuSelect, psus, 'psu');
  console.log('Finished populating dropdowns');
}

// Get compatible components based on current selections
async function getCompatibleComponents() {
  try {
    // Create a cache key based on selected components
    const cacheKey = JSON.stringify(selectedComponents);
    
    // Check if we have cached results
    if (compatibleComponentsCache[cacheKey]) {
      return compatibleComponentsCache[cacheKey];
    }
    
    showLoading('compatibility');
    const response = await fetch('/api/compatible-components', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(selectedComponents),
    });
    
    if (!response.ok) {
      throw new Error('Failed to fetch compatible components');
    }
    
    const compatibleComponents = await response.json();
    hideLoading('compatibility');
    
    // Cache the results
    compatibleComponentsCache[cacheKey] = compatibleComponents;
    
    return compatibleComponents;
  } catch (error) {
    console.error('Error fetching compatible components:', error);
    hideLoading('compatibility');
    return {};
  }
}

// Update dropdowns with compatible components
async function updateCompatibleComponents() {
  const compatibleComponents = await getCompatibleComponents();
  
  populateFilteredDropdown(cpuSelect, compatibleComponents.cpu || allComponents.cpu, 'CPU', selectedComponents.cpu);
  populateFilteredDropdown(motherboardSelect, compatibleComponents.motherboard || allComponents.motherboard, 'Motherboard', selectedComponents.motherboard);
  populateFilteredDropdown(gpuSelect, compatibleComponents.gpu || allComponents.gpu, 'GPU', selectedComponents.gpu);
  populateFilteredDropdown(ramSelect, compatibleComponents.ram || allComponents.ram, 'RAM', selectedComponents.ram);
  populateFilteredDropdown(caseSelect, compatibleComponents.case || allComponents.case, 'Case', selectedComponents.case);
  populateFilteredDropdown(psuSelect, compatibleComponents.psu || allComponents.psu, 'PSU', selectedComponents.psu);
}

// Debounced version of updateCompatibleComponents for better performance
const debouncedUpdateCompatibleComponents = debounce(updateCompatibleComponents, 300);

// Handle component selection
function handleComponentSelection(selectElement, componentType) {
  selectElement.addEventListener('change', () => {
    const selectedValue = selectElement.value;
    selectedComponents[componentType] = selectedValue ? JSON.parse(selectedValue) : null;
    
    // Update compatible components (debounced for performance)
    debouncedUpdateCompatibleComponents();
  });
}

// Check compatibility
async function checkCompatibility() {
  try {
    showLoading('compatibility');
    const response = await fetch('/api/compatibility', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(selectedComponents),
    });
    
    if (!response.ok) {
      throw new Error('Failed to check compatibility');
    }
    
    const result = await response.json();
    hideLoading('compatibility');
    
    // Display results
        
        // Show compatible components for each type
        const componentTypes = ['cpu', 'motherboard', 'gpu', 'ram', 'case', 'psu'];
        const typeNames = {
            'cpu': 'CPUs',
            'motherboard': 'Motherboards',
            'gpu': 'GPUs',
            'ram': 'RAM',
            'case': 'Cases',
            'psu': 'Power Supplies'
        };
        
        // Show compatible components for each type except the selected one
        componentTypes.forEach(type => {
            if (type !== componentType && compatibleComponents[type] && compatibleComponents[type].length > 0) {
                html += `
                    <div class="component-list">
                        <h4>Compatible ${typeNames[type]}:</h4>
                        <ul>
                `;
                
                compatibleComponents[type].forEach(component => {
                    // Skip if this is the already selected component
                    if (selectedComponents[type] && component.id === selectedComponents[type].id) return;
                    
                    html += `<li>${component.name}</li>`;
                });
                
                html += `
                        </ul>
                    </div>
                `;
            }
        });
        
        html += `</div>`;
        
        resultsContent.innerHTML = html;
    } catch (error) {
        console.error('Error fetching compatible components:', error);
        resultsContent.innerHTML = '<p>Error finding compatible components. Please try again.</p>';
    }
}

// Display compatibility results
function displayResults(result) {
    if (result.compatible) {
        resultsContent.innerHTML = `
            <div class="compatibility-result compatible">
                <h3>✅ Compatible!</h3>
                <p>${result.message}</p>
            </div>
        `;
    } else {
        let issuesList = '';
        if (result.issues && result.issues.length > 0) {
            issuesList = `
                <ul class="issues-list">
                    ${result.issues.map(issue => `<li>${issue}</li>`).join('')}
                </ul>
            `;
        }
        
        resultsContent.innerHTML = `
            <div class="compatibility-result incompatible">
                <h3>❌ Incompatible</h3>
                <p>${result.message}</p>
                ${issuesList}
            </div>
        `;
    }
}

// Event Listeners
checkBtn.addEventListener('click', checkCompatibility);

// Initialize dropdown change handlers
handleDropdownChange(cpuSelect, 'cpu');
handleDropdownChange(motherboardSelect, 'motherboard');
handleDropdownChange(gpuSelect, 'gpu');
handleDropdownChange(ramSelect, 'ram');
handleDropdownChange(caseSelect, 'case');
handleDropdownChange(psuSelect, 'psu');

// Initialize the app
document.addEventListener('DOMContentLoaded', initializeDropdowns);
