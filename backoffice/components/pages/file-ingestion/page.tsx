import React, { useLayoutEffect, useState } from 'react';
import {
  Box,
  H2,
  Text,
  Button,
  Tabs,
  Tab,
  DropZone,
  H4,
  Input,
  FormGroup,
  Label,
} from '@adminjs/design-system';
import { ApiClient, useCurrentAdmin } from 'adminjs';
import styled from 'styled-components';
import { Loader } from '@adminjs/design-system';
import { SharedRichTextEditor } from '../../atoms/custom-rich-text-editor.js';
import { getDownloadFileName } from './download-file-name.js';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getApiUrl = (value: unknown): string | null => {
  if (!isRecord(value) || !isRecord(value.config)) {
    return null;
  }

  return typeof value.config.apiUrl === 'string' ? value.config.apiUrl : null;
};

type CurrentDataset = {
  createdAt: string;
  versionName: string | null;
};

const getCurrentDataset = (value: unknown): CurrentDataset | null => {
  if (!isRecord(value) || !isRecord(value.currentDataset)) {
    return null;
  }

  const { createdAt, versionName } = value.currentDataset;
  if (typeof createdAt !== 'string') {
    return null;
  }

  return {
    createdAt,
    versionName: typeof versionName === 'string' ? versionName : null,
  };
};

const formatUploadedAt = (createdAt: string): string => {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) {
    return 'Unknown date';
  }

  const formattedDate = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
  const formattedTime = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);

  return `${formattedDate} at ${formattedTime}`;
};

const getErrorMessage = async (response: Response): Promise<string> => {
  const responseBody = await response.text();

  if (responseBody) {
    try {
      const body: unknown = JSON.parse(responseBody);
      if (isRecord(body) && Array.isArray(body.errors)) {
        const messages = body.errors
          .filter(isRecord)
          .map((error) => error.title)
          .filter((title): title is string => typeof title === 'string');

        if (messages.length > 0) {
          return messages.join('; ');
        }
      }
    } catch (error) {
      if (!(error instanceof SyntaxError)) {
        throw error;
      }
    }
  }

  return `Download failed (${response.status} ${response.statusText})`;
};

const CustomAlert = ({ title, message, onClose }: any) => {
  const Overlay = styled.div`
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    display: flex;
    justify-content: center; /* Center horizontally */
    align-items: center; /* Center vertically */
    background: rgba(255, 255, 255, 0.7);
    z-index: 999;
  `;

  const AlertBox = styled.div`
    position: relative;
    display: flex;
    flex-direction: column;
    background-color: white;
    border: 1px solid #ccc;
    padding: 20px;
    box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
    z-index: 1000;
    text-align: left;
    overflow: auto;
  `;

  return (
    <>
      <Overlay>
        <AlertBox>
          <H4>{title}</H4>
          <Text>{message}</Text>
          <Button mt="xl" onClick={onClose}>
            OK
          </Button>
        </AlertBox>
      </Overlay>
    </>
  );
};

const UploadTab = ({
  props: {
    id,
    label,
    file,
    handleFileUpload,
    handleSubmit,
    isUploading,
    versionName,
    versionNotes,
    handleVersionNameChange,
    handleVersionNotesChange,
    showVersionFields,
  },
}: any) => {
  return (
    <Tab id={id} label={label}>
      <Box
        display="flex"
        flexDirection="column"
        alignItems="center"
        justifyContent="center"
        p="xl"
      >
        {/* Version fields - only show for data tab - MOVED TO TOP */}
        {showVersionFields && (
          <Box width="100%" maxWidth="400px" mb="lg">
            <FormGroup>
              <Label required>Version Name</Label>
              <Input
                value={versionName}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  handleVersionNameChange(e.target.value)
                }
                placeholder="Enter version name (required)"
                required
              />
            </FormGroup>
            <FormGroup mt="md">
              <Label>Version Notes</Label>
              <SharedRichTextEditor
                value={versionNotes}
                onChange={handleVersionNotesChange}
                placeholder="Enter version notes (optional)"
              />
            </FormGroup>
          </Box>
        )}

        {/* File upload section - MOVED TO BOTTOM */}
        <Box width="100%" maxWidth="400px">
          {isUploading == false ? (
            <DropZone
              onChange={(files) => handleFileUpload(id, files[0])}
              multiple={false}
            />
          ) : (
            <Loader />
          )}
        </Box>
        {file && <Text mt="md">File selected: {file.name}</Text>}

        <Box display="flex" justifyContent="center" width="100%" mt="lg">
          <Button onClick={() => handleSubmit(id)}>Send</Button>
        </Box>
      </Box>
    </Tab>
  );
};

const FileIngestion = () => {
  const [currentAdmin] = useCurrentAdmin();
  // Component state
  const [activeTab, setActiveTab] = useState<'scorecard' | 'data'>('scorecard');
  const [scoreCardFile, setScoreCardFile] = useState<File | null>(null);
  const [dataFile, setDataFile] = useState<File | null>(null);
  const [versionName, setVersionName] = useState<string>('');
  const [versionNotes, setVersionNotes] = useState<string>('');
  const [isUploading, setIsUploading] = useState(false);
  const [alertData, setAlertData] = useState<{
    title: string;
    message?: string;
    messages?: string[];
  } | null>();
  const [configError, setConfigError] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  // Weird Adminjs setup
  const adminjsClient = new ApiClient();
  const [config, setConfig] = useState<{ apiUrl: string } | null>(null);
  const [currentDataset, setCurrentDataset] = useState<CurrentDataset | null>(
    null,
  );
  const [isDatasetMetadataLoaded, setIsDatasetMetadataLoaded] = useState(false);

  useLayoutEffect(() => {
    let isMounted = true;

    adminjsClient
      .getPage({ pageName: 'data-upload' })
      .then((response) => {
        const apiUrl = getApiUrl(response.data);

        if (!apiUrl) {
          throw new Error('The API URL is not configured.');
        }

        if (isMounted) {
          setConfig({ apiUrl: apiUrl.replace(/\/$/, '') });
          setCurrentDataset(getCurrentDataset(response.data));
          setIsDatasetMetadataLoaded(true);
        }
      })
      .catch((error: unknown) => {
        if (isMounted) {
          setIsDatasetMetadataLoaded(true);
          setConfigError(
            error instanceof Error
              ? error.message
              : 'Unable to load the API configuration.',
          );
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const handleFileUpload = (tab: string, file: File) => {
    if (tab === 'scorecard') {
      setScoreCardFile(file);
      console.log('Uploading scorecard file', file?.name);
    } else if (tab === 'data') {
      setDataFile(file);
      console.log('Uploading data ingestion file', file?.name);
    }
  };

  const handleSubmit = async (tab: string) => {
    if (!config) {
      setAlertData({
        title: '❌ Error',
        message: 'The API configuration is not available.',
      });
      return;
    }

    const accessToken = currentAdmin?.accessToken;
    if (typeof accessToken !== 'string' || accessToken.length === 0) {
      setAlertData({
        title: '❌ Error',
        message: 'Your admin session is missing an access token.',
      });
      return;
    }

    let endPoint = config.apiUrl;
    let file;

    if (tab === 'scorecard') {
      endPoint += '/admin/upload/scorecard';
      file = scoreCardFile;
    } else if (tab === 'data') {
      endPoint += '/admin/upload/xlsx';
      file = dataFile;

      // Validate version name for data uploads
      if (!versionName.trim()) {
        alert('Please enter a version name for data uploads!');
        return;
      }
    }

    if (!file) {
      alert(`Please upload the ${tab} file first!`);
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    // Add version fields for data uploads
    if (tab === 'data') {
      formData.append('version_name', versionName.trim());
      // Check if version notes has actual content (not just empty HTML tags)
      const cleanVersionNotes = versionNotes.replace(/<[^>]*>/g, '').trim();
      if (cleanVersionNotes) {
        formData.append('version_notes', versionNotes.trim());
      }
    }

    try {
      // /admin is not exposed when the app runs behind a reverse proxy
      setIsUploading(true);
      const response = await fetch(endPoint, {
        method: 'POST',
        body: formData,
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (response.status === 201) {
        setAlertData({
          title: '✅ Done',
          message: 'The file was successfully uploaded.',
        });

        // Clear form fields after successful upload
        if (tab === 'data') {
          setVersionName('');
          setVersionNotes('');
          setDataFile(null);
        } else {
          setScoreCardFile(null);
        }
      } else if (response.status === 409) {
        const body = await response.json();
        const errorMsgs = body.errors.map((error: { title: string }) => {
          return error.title;
        });
        setAlertData({ title: `❌ Error`, message: errorMsgs });
      } else {
        setAlertData({
          title: '❌ Error',
          message: 'An error occurred while uploading the file.',
        });
      }
    } catch (error) {
      setAlertData({ title: '❌ Error', message: error.message });
    } finally {
      setIsUploading(false);
    }
  };

  const handleDownload = async () => {
    setDownloadError(null);
    setDownloaded(false);

    if (!config) {
      setDownloadError('The API configuration is not available.');
      return;
    }

    const accessToken = currentAdmin?.accessToken;
    if (typeof accessToken !== 'string' || accessToken.length === 0) {
      setDownloadError('Your admin session is missing an access token.');
      return;
    }

    setIsDownloading(true);

    try {
      const response = await fetch(`${config.apiUrl}/admin/export/xlsx`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const workbook = await response.blob();
      const downloadUrl = URL.createObjectURL(workbook);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = getDownloadFileName(
        response.headers.get('content-disposition'),
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(downloadUrl);
      setDownloaded(true);
    } catch (error: unknown) {
      setDownloadError(
        error instanceof Error
          ? error.message
          : 'Unable to download the dataset.',
      );
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <Box variant="grey">
      <Box variant="white">
        <H2>Data upload</H2>
        <Text>
          Use this page to update the available data. You must upload both files
          in the correct order:
        </Text>
        <Text>
          1. Upload the scorecard file first - this is required each time you
          want to upload new data
        </Text>
        <Text>
          2. Upload the data file - this will replace any existing data. You
          must provide a version name and can optionally add version notes.
        </Text>
        {!configError && (
          <Text mt="lg" style={{ fontWeight: 'bold', fontSize: '1rem' }}>
            {!isDatasetMetadataLoaded
              ? 'Loading current dataset information...'
              : currentDataset
                ? `Current dataset uploaded: ${formatUploadedAt(
                    currentDataset.createdAt,
                  )} — ${currentDataset.versionName || 'Unnamed version'}`
                : 'No current dataset upload has been recorded.'}
          </Text>
        )}
        <Box
          mt="lg"
          display="flex"
          flexDirection="column"
          alignItems="flex-start"
        >
          <Button
            variant="primary"
            onClick={handleDownload}
            disabled={isDownloading || !config}
          >
            {isDownloading
              ? 'Preparing download...'
              : 'Download current dataset'}
          </Button>
          {configError && (
            <Text color="error" mt="lg">
              {configError}
            </Text>
          )}
          {downloadError && (
            <Text color="error" mt="lg">
              {downloadError}
            </Text>
          )}
          {downloaded && (
            <Text color="success" mt="lg">
              The current dataset download has started.
            </Text>
          )}
        </Box>
      </Box>
      <Box mt="xxl" display="flex" flexDirection="column" variant="white">
        <Tabs
          currentTab={activeTab}
          onChange={(tabId) => setActiveTab(tabId as 'scorecard' | 'data')}
        >
          <UploadTab
            props={{
              id: 'scorecard',
              label: 'Project Scorecards',
              file: scoreCardFile,
              handleFileUpload,
              handleSubmit,
              isUploading,
              showVersionFields: false,
            }}
          />
          <UploadTab
            props={{
              id: 'data',
              label: 'Data ingestion',
              file: dataFile,
              handleFileUpload,
              handleSubmit,
              isUploading,
              versionName,
              versionNotes,
              handleVersionNameChange: setVersionName,
              handleVersionNotesChange: setVersionNotes,
              showVersionFields: true,
            }}
          />
        </Tabs>
      </Box>
      {alertData && (
        <CustomAlert
          title={alertData.title}
          message={alertData.message}
          onClose={() => {
            setAlertData(null);
          }}
        />
      )}
    </Box>
  );
};

export default FileIngestion;
