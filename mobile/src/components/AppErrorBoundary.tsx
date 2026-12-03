import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const errorBoundaryStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F7F5',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111110',
  },
  message: {
    fontSize: 13,
    color: '#57534E',
    textAlign: 'center',
    lineHeight: 19,
  },
  retryBtn: {
    marginTop: 8,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 999,
    backgroundColor: '#111110',
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
});

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { errorMessage: string | null }
> {
  state = { errorMessage: null as string | null };

  static getDerivedStateFromError(error: unknown) {
    return {
      errorMessage:
        error instanceof Error ? error.message : 'Đã xảy ra lỗi không mong muốn.',
    };
  }

  componentDidCatch(error: unknown) {
    console.warn('[ShotDropVN] Caught UI error:', error);
  }

  private handleReset = () => {
    this.setState({ errorMessage: null });
  };

  render() {
    if (this.state.errorMessage) {
      return (
        <View style={errorBoundaryStyles.container}>
          <Text style={errorBoundaryStyles.title}>
            Ứng dụng gặp sự cố tạm thời
          </Text>
          <Text style={errorBoundaryStyles.message}>
            {this.state.errorMessage}
          </Text>
          <Pressable
            onPress={this.handleReset}
            style={errorBoundaryStyles.retryBtn}
          >
            <Text style={errorBoundaryStyles.retryBtnText}>Thử lại</Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}
